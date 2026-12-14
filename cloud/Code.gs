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
