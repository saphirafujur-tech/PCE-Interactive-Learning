// PCE Interactive Learning — almacenamiento privado de borradores.
// Desplegar como aplicación web: ejecutar como Yo; acceso Solo yo.
const EDITOR_URL = 'https://raw.githubusercontent.com/saphirafujur-tech/PCE-Interactive-Learning/genially/editor/index.html';
const FOLDER_KEY = 'PCE_PRIVATE_DRAFT_FOLDER_V1';
const MAX_BYTES = 9000000;

function doGet() {
  const response = UrlFetchApp.fetch(EDITOR_URL, {muteHttpExceptions:true});
  if (response.getResponseCode() !== 200) throw new Error('No se pudo cargar el editor de GitHub.');
  return HtmlService.createHtmlOutput(response.getContentText())
    .setTitle('Taller PCE · Mis borradores');
}

function draftFolder_() {
  const props = PropertiesService.getUserProperties();
  let id = props.getProperty(FOLDER_KEY);
  if (id) return DriveApp.getFolderById(id);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    id = props.getProperty(FOLDER_KEY);
    if (id) return DriveApp.getFolderById(id);
    const folder = DriveApp.createFolder('PCE · Borradores privados');
    props.setProperty(FOLDER_KEY, folder.getId());
    return folder;
  } finally { lock.releaseLock(); }
}

function ownedDraft_(folder, id) {
  const file = DriveApp.getFileById(String(id));
  const parents = file.getParents();
  let matches = false;
  while (parents.hasNext()) if (parents.next().getId() === folder.getId()) matches = true;
  if (!matches || file.isTrashed() || !file.getName().endsWith('.pce.json')) throw new Error('Borrador no encontrado en tu carpeta PCE.');
  return file;
}

function readEnvelope_(file) {
  const x = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
  if (!x || x.format !== 'pce-cloud-v1' || typeof x.version !== 'string' || typeof x.raw !== 'string') throw new Error('Borrador no válido.');
  return x;
}

function listDrafts() {
  const iterator = draftFolder_().getFiles();
  const items = [];
  while (iterator.hasNext()) {
    const file = iterator.next();
    if (!file.isTrashed() && file.getName().endsWith('.pce.json')) items.push({id:file.getId(), name:file.getName().slice(0,-9), updated:file.getLastUpdated().getTime()});
  }
  return items.sort((a,b)=>b.updated-a.updated);
}

function loadDraft(id) {
  const file = ownedDraft_(draftFolder_(), id);
  const x = readEnvelope_(file);
  return {id:file.getId(), version:x.version, raw:x.raw};
}

function saveDraft(id, expectedVersion, raw) {
  if (typeof raw !== 'string' || Utilities.newBlob(raw).getBytes().length > MAX_BYTES) throw new Error('El borrador supera 9 MB. Reduce las imágenes o guarda una copia JSON local.');
  const draft = JSON.parse(raw);
  if (!draft || !Array.isArray(draft.blocks) || typeof draft.title !== 'string') throw new Error('Borrador no válido.');
  const folder = draftFolder_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const version = Utilities.getUuid();
    const envelope = JSON.stringify({format:'pce-cloud-v1', version:version, raw:raw});
    if (Utilities.newBlob(envelope).getBytes().length > MAX_BYTES) throw new Error('El borrador supera el límite de almacenamiento. Reduce las imágenes.');
    const name = ([draft.subject, draft.year, draft.title.trim() || 'Sin título'].join(' · ').replace(/[\r\n]/g,' ').slice(0,170)) + '.pce.json';
    let file;
    if (id) {
      file = ownedDraft_(folder,id);
      if (readEnvelope_(file).version !== expectedVersion) throw new Error('Otra sesión ha modificado este borrador. Guarda una copia nueva o vuelve a abrir la versión de Drive.');
      file.setContent(envelope);
      file.setName(name);
    } else {
      file = folder.createFile(name,envelope,MimeType.PLAIN_TEXT);
    }
    return {id:file.getId(), version:version, name:name};
  } finally { lock.releaseLock(); }
}


// Publicación: token fine-grained de GitHub, Contents: Read and write,
// limitado a este repositorio. Guardarlo SOLO en Propiedades de secuencia
// de comandos (GITHUB_TOKEN), nunca en el HTML ni en el repositorio.
// Mantener la aplicación web con acceso Solo yo.
const PCE_REPO = 'saphirafujur-tech/PCE-Interactive-Learning';
const PCE_BRANCH = 'genially';
const PCE_PUBLIC = 'https://saphirafujur-tech.github.io/PCE-Interactive-Learning/';
const PCE_PATH = /^lecciones\/(fisica|biologia|quimica|matematicas-ii|matematicas-ccss)\/[a-z0-9]+(?:-[a-z0-9]+)*\/index\.html$/;
const PCE_SUBJECTS = {'fisica':'Física','biologia':'Biología','quimica':'Química','matematicas-ii':'Matemáticas II','matematicas-ccss':'Matemáticas CCSS'};
function github_(method, path, body, allow404) {
  const token=PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if(!token) throw new Error('Falta configurar GITHUB_TOKEN en las propiedades del proyecto Apps Script.');
  const options={method:method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},muteHttpExceptions:true};
  if(body!==undefined){options.contentType='application/json';options.payload=JSON.stringify(body);}
  const res=UrlFetchApp.fetch('https://api.github.com/repos/'+PCE_REPO+path,options), code=res.getResponseCode();
  if(code===404&&allow404)return null;
  if(code<200||code>=300)throw new Error('GitHub devolvió '+code+'. Comprueba permisos del token, conexión y que no haya otra publicación simultánea.');
  return JSON.parse(res.getContentText());
}
function publicationStatus(){
  if(!PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN'))return {ready:false};
  const r=github_('get','/git/ref/heads/'+PCE_BRANCH);
  return {ready:!!r.object.sha};
}
function publishLesson(meta,html,overwrite){
  if(!meta||typeof meta.path!=='string'||!PCE_PATH.test(meta.path)||meta.path.length>170)throw new Error('Ruta de lección no válida.');
  const subject=PCE_SUBJECTS[meta.path.split('/')[1]], title=String(meta.title||'').trim();
  if(!title||title.length>180||!['Y12','Y13'].includes(meta.year)||meta.subject!==subject)throw new Error('Revisa título, curso y asignatura.');
  if(typeof html!=='string'||!/^<!doctype html>/i.test(html)||Utilities.newBlob(html).getBytes().length>MAX_BYTES)throw new Error('HTML no válido o mayor de 9 MB.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const head=github_('get','/git/ref/heads/'+PCE_BRANCH).object.sha;
    const commit=github_('get','/git/commits/'+head);
    const existing=github_('get','/contents/'+meta.path+'?ref='+head,undefined,true);
    if(existing&&!overwrite)throw new Error('Ya existe una lección en esta dirección. Usa Actualizar lección si realmente quieres sustituirla.');
    if(!existing&&overwrite)throw new Error('No existe una lección publicada en esta dirección. Usa Publicar lección.');
    const catFile=github_('get','/contents/catalog.json?ref='+head,undefined,true);
    let list=[];
    if(catFile){if(catFile.encoding!=='base64')throw new Error('Catálogo demasiado grande.');list=JSON.parse(Utilities.newBlob(Utilities.base64Decode(catFile.content.replace(/\s/g,''))).getDataAsString('UTF-8'));if(!Array.isArray(list))throw new Error('Catálogo no válido.');}
    list=list.filter(x=>x.path!==meta.path);
    list.push({path:meta.path,title:title,subject:subject,year:meta.year,updated:new Date().toISOString()});
    const makeBlob=s=>github_('post','/git/blobs',{content:Utilities.base64Encode(Utilities.newBlob(s).getBytes()),encoding:'base64'}).sha;
    const htmlSha=makeBlob(html),catSha=makeBlob(JSON.stringify(list,null,2));
    const tree=github_('post','/git/trees',{base_tree:commit.tree.sha,tree:[{path:meta.path,mode:'100644',type:'blob',sha:htmlSha},{path:'catalog.json',mode:'100644',type:'blob',sha:catSha}]});
    const next=github_('post','/git/commits',{message:(overwrite?'Actualizar':'Publicar')+' lección: '+title,tree:tree.sha,parents:[head]});
    github_('patch','/git/refs/heads/'+PCE_BRANCH,{sha:next.sha,force:false});
    return {path:meta.path,url:PCE_PUBLIC+meta.path.replace(/index\.html$/,''),commit:next.sha};
  }finally{lock.releaseLock();}
}
