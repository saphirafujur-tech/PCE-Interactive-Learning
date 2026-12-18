// OneNote -> Google Drive -> borradores privados PCE. No publica en GitHub.
const ON_FOLDER_KEY = 'PCE_ONENOTE_INBOX_V1';
const ON_STATUS_KEY = 'PCE_ONENOTE_STATUS_V1';
const ON_FOLDER_NAME = 'PCE OneNote - Entrada privada';
const ON_PDF_MAX = 2000000; // Limite actual del editor PCE.
const ON_SUBJECTS = ['Física','Biología','Química','Matemáticas II','Matemáticas CCSS'];
const ON_PREFIX = 'pce-onenote-v1:';

function oneNoteStatus() {
  const p = PropertiesService.getUserProperties();
  const id = p.getProperty(ON_FOLDER_KEY);
  return {folderUrl:id ? 'https://drive.google.com/drive/folders/'+id : '',
    automatic:ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='syncOneNoteNow'),
    last:JSON.parse(p.getProperty(ON_STATUS_KEY)||'null')};
}
function setupOneNote() {
  const p = PropertiesService.getUserProperties(), lock=LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    let id=p.getProperty(ON_FOLDER_KEY);
    if (!id) {id=DriveApp.createFolder(ON_FOLDER_NAME).getId();p.setProperty(ON_FOLDER_KEY,id);}
    else if (DriveApp.getFolderById(id).isTrashed()) throw new Error('Restaura la carpeta de OneNote desde la papelera de Drive.');
    if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='syncOneNoteNow'))
      ScriptApp.newTrigger('syncOneNoteNow').timeBased().everyMinutes(10).create();
    return oneNoteStatus();
  } finally {lock.releaseLock();}
}
function stopOneNoteSync() {
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='syncOneNoteNow').forEach(t=>ScriptApp.deleteTrigger(t));
  return oneNoteStatus();
}
function onHex_(bytes) {return bytes.map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');}
function onDescription_(f) {
  const s=f.getDescription()||'';
  if (!s.startsWith(ON_PREFIX)) return null;
  try {const x=JSON.parse(s.slice(ON_PREFIX.length)); return /^[a-f0-9]{32}$/.test(x.id)?x:null;}catch(e){return null;}
}
function onMeta_(x,id) {
  if (!x || x.id!==id || x.format!=='pce-onenote-v1' || !ON_SUBJECTS.includes(x.subject) || !['Y12','Y13'].includes(x.year) || typeof x.title!=='string' || !x.title.trim() || x.title.length>180 || !/^[a-f0-9]{64}$/.test(x.sha256)) throw new Error('Ficha OneNote no válida.');
  return {id:id,title:x.title.trim(),subject:x.subject,year:x.year,sha256:x.sha256};
}
function onDraftName_(d){return [d.subject,d.year,d.title.trim()||'Sin título'].join(' · ').replace(/[\r\n]/g,' ').slice(0,170)+'.pce.json';}
function onDocument_(meta,data){return {kind:'pdf',data:data,url:'',title:'Apuntes manuscritos · OneNote',name:'onenote-'+meta.id+'.pdf',position:'after'};}
// Funcion pura: conserva los cambios hechos en el Taller y sustituye solo el PDF vinculado.
function onMerge_(draft,old,meta,data) {
  if (!draft) return {title:meta.title,subject:meta.subject,year:meta.year,intro:'',publishedPath:'',inlineImages:{},inlineDocuments:{},blocks:[{type:'document',title:'Apuntes manuscritos',body:'',answer:'',image:'',gallery:[],videos:[],documents:[onDocument_(meta,data)],animation:'none'}]};
  const targets=[];
  for (const b of draft.blocks||[]) for (const d of b.documents||[]) if(d.kind==='pdf'&&d.name==='onenote-'+meta.id+'.pdf') targets.push(d);
  for (const d of Object.values(draft.inlineDocuments||{})) if(d.kind==='pdf'&&d.name==='onenote-'+meta.id+'.pdf') targets.push(d);
  if(targets.length!==1) throw new Error('El PDF vinculado se ha eliminado o duplicado en el Taller. No se sobrescribe el borrador.');
  targets[0].data=data;
  for (const k of ['title','subject','year']) if(draft[k]===old[k])draft[k]=meta[k];
  return draft;
}
function syncOneNoteNow() {
  const props=PropertiesService.getUserProperties(), folderId=props.getProperty(ON_FOLDER_KEY);
  if(!folderId) throw new Error('Primero activa OneNote.');
  const drafts=draftFolder_(), inbox=DriveApp.getFolderById(folderId), lock=LockService.getScriptLock();
  if(!lock.tryLock(1000)) return {busy:true};
  const result={at:new Date().toISOString(),created:0,updated:0,unchanged:0,waiting:0,issues:[]};
  const issue=(s)=>{if(result.issues.length<12)result.issues.push(s);};
  try {
    if(inbox.isTrashed())throw new Error('Carpeta OneNote en la papelera.');
    const known={}, it=drafts.getFiles();
    while(it.hasNext()) {const f=it.next();if(f.isTrashed()||!f.getName().endsWith('.pce.json'))continue;const m=onDescription_(f);if(m){if(!known[m.id])known[m.id]=[];known[m.id].push({f:f,meta:m});}}
    const files={}, list=inbox.getFiles();
    while(list.hasNext()) {const f=list.next();if(f.isTrashed())continue;const name=f.getName(), m=name.match(/^onenote-([a-f0-9]{32})\.(json|pdf)$/);if(!m)continue;const entry=files[m[1]]||(files[m[1]]={json:[],pdf:[]});entry[m[2]].push(f);}
    const start=Date.now();
    for (const id of Object.keys(files)) {
      if(Date.now()-start>230000){result.waiting++;continue;}
      const pair=files[id]; if(pair.json.length!==1||pair.pdf.length!==1){result.waiting++;continue;}
      let label=id.slice(0,8);
      try {
        if(pair.json[0].getSize()>16000) throw new Error('Ficha demasiado grande.');
        const meta=onMeta_(JSON.parse(pair.json[0].getBlob().getDataAsString('UTF-8')),id); label=meta.title;
        const matches=known[id]||[];
        if(matches.length>1)throw new Error('Hay varios borradores vinculados. Revisa las copias.');
        const existing=matches[0];
        if(existing&&JSON.stringify(existing.meta)===JSON.stringify(meta)){result.unchanged++;continue;}
        if(pair.pdf[0].getSize()>ON_PDF_MAX)throw new Error('PDF mayor de 2 MB; divide la página en apuntes más pequeños.');
        const bytes=pair.pdf[0].getBlob().getBytes();
        if(bytes.length>ON_PDF_MAX||bytes.length<12||String.fromCharCode(...bytes.slice(0,5))!=='%PDF-')throw new Error('El archivo no es un PDF válido o supera 2 MB.');
        if(onHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes))!==meta.sha256){result.waiting++;continue;}
        const current=existing?JSON.parse(readEnvelope_(existing.f).raw):null;
        const next=onMerge_(current,existing?existing.meta:null,meta,Utilities.base64Encode(bytes));
        const raw=JSON.stringify(next), envelope=JSON.stringify({format:'pce-cloud-v1',version:Utilities.getUuid(),raw:raw});
        if(Utilities.newBlob(envelope).getBytes().length>MAX_BYTES)throw new Error('El borrador supera 9 MB; reduce el resto de adjuntos.');
        const desc=ON_PREFIX+JSON.stringify(meta);
        if(existing){existing.f.setContent(envelope);existing.f.setName(onDraftName_(next));existing.f.setDescription(desc);result.updated++;}
        else {const f=drafts.createFile(onDraftName_(next),envelope,MimeType.PLAIN_TEXT);f.setDescription(desc);result.created++;}
      } catch(e){issue(label+': '+e.message);}
    }
    return result;
  } finally {try{props.setProperty(ON_STATUS_KEY,JSON.stringify(result));}finally{lock.releaseLock();}}
}
