const fs=require('fs'),vm=require('vm'),crypto=require('crypto'),assert=require('assert');
const blob=s=>({getBytes:()=>Array.from(Buffer.from(s)),getDataAsString:()=>Buffer.from(s).toString('utf8')});
function file(name,content){return {name,content,desc:'',getName(){return this.name},setName(n){this.name=n},getDescription(){return this.desc},setDescription(s){this.desc=s},getBlob(){return blob(this.content)},getSize(){return Buffer.byteLength(this.content)},setContent(s){this.content=s},isTrashed(){return false}}}
function iterator(xs){let i=0;return {hasNext:()=>i<xs.length,next:()=>xs[i++]}}
const draftFiles=[], inboxFiles=[], props=new Map(); props.set('PCE_ONENOTE_INBOX_V1','inbox');
const drafts={getFiles:()=>iterator(draftFiles),createFile:(n,s)=>{let f=file(n,s);draftFiles.push(f);return f}};
const inbox={isTrashed:()=>false,getFiles:()=>iterator(inboxFiles)};
const c={PropertiesService:{getUserProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},DriveApp:{getFolderById:()=>inbox},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{DigestAlgorithm:{SHA_256:'sha'},computeDigest:(a,b)=>Array.from(crypto.createHash('sha256').update(Buffer.from(b)).digest()),base64Encode:b=>Buffer.from(b).toString('base64'),newBlob:blob,getUuid:()=>crypto.randomUUID()},MimeType:{PLAIN_TEXT:'text'},MAX_BYTES:9000000,draftFolder_:()=>drafts,readEnvelope_:f=>JSON.parse(f.content)};
vm.createContext(c);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../cloud/OneNote.gs'),'utf8'),c);const sync=()=>vm.runInContext('syncOneNoteNow()',c);
const id='a'.repeat(32),pdf='%PDF-1.7\nSynthetic test content\n%%EOF';
const meta={format:'pce-onenote-v1',id,title:'Campo eléctrico',subject:'Física',year:'Y12',sha256:crypto.createHash('sha256').update(pdf).digest('hex')};
const pf=file(`onenote-${id}.pdf`,pdf),jf=file(`onenote-${id}.json`,JSON.stringify(meta));inboxFiles.push(pf,jf);
assert.equal(sync().created,1);assert.equal(draftFiles.length,1);assert.equal(sync().unchanged,1);
let d=JSON.parse(draftFiles[0].content),raw=JSON.parse(d.raw);raw.intro='Introducción editada';raw.title='Mi título';raw.blocks.push({type:'exercise',body:'Ejercicio añadido'});d.raw=JSON.stringify(raw);draftFiles[0].content=JSON.stringify(d);
const newpdf=pdf+'\nupdated';meta.sha256=crypto.createHash('sha256').update(newpdf).digest('hex');meta.title='Campo eléctrico y potencial';jf.content=JSON.stringify(meta);
assert.equal(sync().waiting,1);assert.equal(sync().updated,0);pf.content=newpdf;
assert.equal(sync().updated,1);assert.equal(draftFiles.length,1);d=JSON.parse(draftFiles[0].content);raw=JSON.parse(d.raw);assert.equal(raw.title,'Mi título');assert.equal(raw.intro,'Introducción editada');assert.equal(raw.blocks[1].body,'Ejercicio añadido');assert.equal(Buffer.from(raw.blocks[0].documents[0].data,'base64').toString(),newpdf);
assert.equal(sync().unchanged,1);raw.blocks[0].documents=[];d.raw=JSON.stringify(raw);draftFiles[0].content=JSON.stringify(d);pf.content+='\nnew';meta.sha256=crypto.createHash('sha256').update(pf.content).digest('hex');jf.content=JSON.stringify(meta);assert.equal(sync().issues.length,1);assert.equal(JSON.parse(JSON.parse(draftFiles[0].content).raw).blocks[0].documents.length,0);
console.log('PASS: new draft, unchanged, digest mismatch, update keeps manual edits, duplicate prevention, removed attachment conflict.');
