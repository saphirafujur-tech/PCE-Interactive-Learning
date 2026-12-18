# Windows PowerShell 5.1, OneNote de escritorio y Google Drive para ordenadores.
# Solo lee el bloc PCE Interactive Learning. No accede a otros blocs ni publica nada.
param([switch]$Once,[switch]$ChooseFolder)
$ErrorActionPreference = 'Stop'
$notebookName = 'PCE Interactive Learning'
$folderName = 'PCE OneNote - Entrada privada'
$settingsDir = Join-Path $env:LOCALAPPDATA 'PCE-OneNote'
$settingsFile = Join-Path $settingsDir 'config.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$limit = 2000000
function Write-Json($path,$obj) {
    [System.IO.File]::WriteAllText($path,($obj | ConvertTo-Json -Depth 5),$script:utf8)
}
function Normalize-Name([string]$value) {
    $s = $value.Normalize([Text.NormalizationForm]::FormD) -replace '\p{Mn}',''
    return ($s.Trim() -replace '\s+',' ').ToLowerInvariant()
}
$subjects = @{
    'fisica'=('F'+[char]0x00ED+'sica'); 'biologia'=('Biolog'+[char]0x00ED+'a');
    'quimica'=('Qu'+[char]0x00ED+'mica'); 'matematicas ii'=('Matem'+[char]0x00E1+'ticas II');
    'matematicas ccss'=('Matem'+[char]0x00E1+'ticas CCSS')
}
function Page-Key([string]$id) {
    $sha=[Security.Cryptography.SHA256]::Create()
    try {return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($id)))).Replace('-','').ToLowerInvariant().Substring(0,32)}
    finally {$sha.Dispose()}
}
function Select-Inbox {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog=New-Object Windows.Forms.FolderBrowserDialog
    $dialog.Description='Selecciona la carpeta PCE OneNote - Entrada privada dentro de Google Drive'
    $dialog.ShowNewFolderButton=$false
    try {
        if($dialog.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) {throw 'Seleccion de carpeta cancelada.'}
        $selected=$dialog.SelectedPath
        if((Split-Path -Leaf $selected) -ne $script:folderName){throw ('Selecciona exactamente la carpeta '+$script:folderName)}
        New-Item -ItemType Directory -Path $script:settingsDir -Force | Out-Null
        Write-Json $script:settingsFile @{inbox=$selected}
        return $selected
    } finally {$dialog.Dispose()}
}
function Get-Inbox {
    if(!$script:ChooseFolder -and (Test-Path -LiteralPath $script:settingsFile)) {
        $cfg=Get-Content -LiteralPath $script:settingsFile -Raw | ConvertFrom-Json
        if($cfg.inbox -and (Test-Path -LiteralPath $cfg.inbox -PathType Container) -and (Split-Path -Leaf $cfg.inbox) -eq $script:folderName){return [string]$cfg.inbox}
    }
    return Select-Inbox
}
function Get-SubjectAndYear($page) {
    $section=$page.ParentNode
    if($section.LocalName -ne 'Section'){return $null}
    $year=$section.GetAttribute('name').Trim().ToUpperInvariant()
    if($year -notin @('Y12','Y13')){return $null}
    $group=$section.ParentNode
    if($group.LocalName -ne 'SectionGroup' -or $group.ParentNode.LocalName -ne 'Notebook'){return $null}
    $key=Normalize-Name ($group.GetAttribute('name'))
    if(!$script:subjects.ContainsKey($key)){return $null}
    return @{subject=[string]$script:subjects[$key];year=$year}
}
function Sync-Pages([string]$inbox) {
    if(!(Test-Path -LiteralPath $inbox -PathType Container)){throw 'La carpeta de Drive no esta disponible.'}
    $one=New-Object -ComObject OneNote.Application
    try {
        [string]$rootXml=''
        $one.GetHierarchy('',2,[ref]$rootXml)
        [xml]$root=$rootXml
        $notebooks=@($root.SelectNodes("//*[local-name()='Notebook']") | Where-Object {$_.GetAttribute('name') -eq $script:notebookName})
        if($notebooks.Count -ne 1){throw ('Abre un unico bloc llamado '+$script:notebookName+' en OneNote.')}
        [string]$pageXml=''
        $one.GetHierarchy($notebooks[0].GetAttribute('ID'),4,[ref]$pageXml)
        [xml]$tree=$pageXml
        $seen=0; $done=0
        foreach($page in $tree.SelectNodes("//*[local-name()='Page']")) {
            $class=Get-SubjectAndYear $page
            if($null -eq $class){continue}
            if($page.GetAttribute('isInRecycleBin') -eq 'true' -or $page.GetAttribute('isDeleted') -eq 'true'){continue}
            $id=$page.GetAttribute('ID'); $title=$page.GetAttribute('name').Trim()
            if(!$id -or !$title){continue}
            if($title.Length -gt 180){$title=$title.Substring(0,180)}
            $seen++
            $stamp=$page.GetAttribute('lastModifiedTime')
            $key=Page-Key $id
            $pdfPath=Join-Path $inbox ('onenote-'+$key+'.pdf')
            $jsonPath=Join-Path $inbox ('onenote-'+$key+'.json')
            $tmp=Join-Path ([IO.Path]::GetTempPath()) ('PCE-OneNote-'+[guid]::NewGuid().ToString('N')+'.pdf')
            try {
                if($stamp -and (Test-Path -LiteralPath $pdfPath) -and (Test-Path -LiteralPath $jsonPath)) {
                    $previous=$null
                    try {$previous=Get-Content -LiteralPath $jsonPath -Raw -Encoding UTF8 | ConvertFrom-Json}catch{}
                    if($previous -and $previous.modified -eq $stamp -and $previous.title -eq $title -and $previous.subject -eq $class.subject -and $previous.year -eq $class.year) {continue}
                }
                # pfPDF = 3. La exportacion se hace a una ruta temporal nueva.
                $one.Publish($id,$tmp,3,'')
                if(!(Test-Path -LiteralPath $tmp -PathType Leaf)){throw 'OneNote no ha creado el PDF.'}
                $size=(Get-Item -LiteralPath $tmp).Length
                if($size -lt 12 -or $size -gt $script:limit){throw 'PDF vacio o mayor de 2 MB. Divide esta pagina de apuntes.'}
                $hash=(Get-FileHash -LiteralPath $tmp -Algorithm SHA256).Hash.ToLowerInvariant()
                $meta=@{format='pce-onenote-v1';id=$key;title=$title;subject=$class.subject;year=$class.year;modified=$stamp;sha256=$hash}
                # Primero el PDF y luego su ficha; Apps Script verifica el hash antes de importarlo.
                Copy-Item -LiteralPath $tmp -Destination $pdfPath -Force
                Write-Json $jsonPath $meta
                Write-Host ('  Exportado: '+$class.subject+' '+$class.year+' - '+$title) -ForegroundColor Green
                $done++
            } catch {Write-Warning ($title+': '+$_.Exception.Message)}
            finally {if(Test-Path -LiteralPath $tmp){Remove-Item -LiteralPath $tmp -Force}}
        }
        Write-Host (('{0}: {1} paginas PCE; {2} exportadas o actualizadas.' -f (Get-Date -Format 'HH:mm:ss'),$seen,$done))
        if($seen -eq 0){Write-Host 'Crea grupos de secciones por asignatura, secciones Y12/Y13 y una pagina de prueba.' -ForegroundColor Yellow}
    } finally {if($null -ne $one){[void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($one)}}
}
$mutex=New-Object System.Threading.Mutex -ArgumentList $false,'Local\PCE-OneNote-Bridge'
$locked=$false
try {
    try {$locked=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$locked=$true}
    if(!$locked){throw 'El sincronizador ya esta abierto.'}
    $inbox=Get-Inbox
    Write-Host ('Carpeta privada: '+$inbox)
    Write-Host 'No publica en GitHub. Ctrl+C o cerrar esta ventana detiene la exportacion.'
    do {
        try {Sync-Pages $inbox} catch {Write-Warning $_.Exception.Message; if($Once){throw}}
        if(!$Once){Start-Sleep -Seconds 120}
    } while(!$Once)
} finally {if($locked){$mutex.ReleaseMutex()};$mutex.Dispose()}
