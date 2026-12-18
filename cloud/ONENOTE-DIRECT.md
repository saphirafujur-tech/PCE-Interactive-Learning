# OneNote → Taller PCE sin sincronizador de Windows

## Activación (una sola vez)

1. Abre tu proyecto de Apps Script del Taller. Conserva **Code.gs** y el token de GitHub.
2. En **OneNote.gs**, sustituye el contenido completo por el [código actualizado](OneNote.gs).
3. Guarda y ejecuta **setupOneNote**. Se mantiene la carpeta privada de entrada existente, se crean las subcarpetas y se reactiva la revisión automática cada 10 minutos si estaba pausada.
4. Implementar → Gestionar implementaciones → lápiz → Nueva versión → Implementar. Mantén acceso Solo yo y el mismo usuario de ejecución.
5. Abre de nuevo el Taller y, en **Apuntes de OneNote**, comprueba que pone sincronización automática activa. Abre la carpeta privada de entrada.

## Exportar apuntes

En la aplicación de escritorio OneNote, exporta la página como PDF. En el selector Guardar como, elige tu Google Drive sincronizado → Mi unidad → **PCE OneNote - Entrada privada** → asignatura → curso y pon un nombre descriptivo.

Ejemplo:

```
PCE OneNote - Entrada privada/
  Física/
    Y12/
      Campo eléctrico.pdf
    Y13/
  Biología/
    Y12/
    Y13/
  Química/
    Y12/
    Y13/
  Matemáticas II/
    Y12/
    Y13/
  Matemáticas CCSS/
    Y12/
    Y13/
```

Si estás en un ordenador sin Google Drive instalado, exporta el PDF como archivo local y súbelo mediante drive.google.com a la misma carpeta. El Taller no depende de que permanezca encendido ningún ordenador una vez que el archivo está en Google Drive.

La revisión automática se ejecuta aproximadamente cada 10 minutos. También puedes pulsar **Importar ahora** cuando Drive haya terminado de subir el PDF y abrir el resultado desde **Mis borradores en la nube**.

- Título: nombre del PDF (sin extensión).
- Asignatura y curso: se deducen de las carpetas.
- Si actualizas un PDF, guarda con el mismo nombre y sobrescribe el archivo anterior. El Taller conserva los ejercicios, vídeos, título personalizado y otras ediciones que hayas guardado, y actualiza el PDF vinculado. Si editabas un borrador durante la sincronización, vuelve a abrirlo antes de seguir guardando.
- Si cambias de nombre o de carpeta al PDF se crea otra lección. Si Drive crea dos archivos con el mismo nombre, se muestra un aviso y no se elige uno arbitrariamente.
- No se importan los archivos fuera de las subcarpetas configuradas. No guardes allí información reservada ni documentos de alumnos.
- El PDF tiene el límite anterior de 2 MB; si pesa más, comprímelo o divide la página. El borrador completo debe caber en 9 MB.
- La escritura manuscrita queda preservada tal como aparece en el PDF, no convertida en texto.
- El borrador es privado. Para compartirlo, pulsa **Publicar lección** o **Actualizar lección publicada** cuando lo decidas.
- Puedes detener la revisión con **Pausar automática**. No hace falta usar los archivos del puente de Windows para este flujo. La compatibilidad con el puente anterior se conserva.

La lógica se ha probado con archivos y servicios de Drive simulados; comprueba una exportación real tras actualizar la implementación.
