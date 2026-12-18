# OneNote → Taller PCE (Windows)

Importa una copia PDF de cada página de un único bloc de OneNote, con su escritura manuscrita, al Taller de Lecciones. Los borradores son privados. No se publica nada automáticamente, ni se solicita tu contraseña Microsoft, token GitHub o permisos de acceso a tus otros blocs.

## 1. Activar el Taller

1. Abre tu proyecto de Google Apps Script del Taller PCE, el que ya contiene `Code.gs` y las propiedades de GitHub. **No borres ni sustituyas ese archivo.**
2. En Archivos, pulsa `+` → Secuencia de comandos. Llámala `OneNote`. Copia todo el [contenido de OneNote.gs](../cloud/OneNote.gs) en el archivo nuevo. Guarda.
3. Selecciona la función `setupOneNote` en el desplegable superior y pulsa Ejecutar. Autoriza los permisos de Google Drive y los activadores de tu propio proyecto cuando Google lo solicite. Se crea `PCE OneNote - Entrada privada` en Mi unidad y un activador de importación cada 10 minutos. No compartas esa carpeta.
4. Implementar → Gestionar implementaciones → editar la implementación existente → Nueva versión → Implementar. Mantén el acceso **Solo yo** y el mismo usuario de ejecución. Así conservas la dirección privada actual, los borradores y el token.
5. Abre el Taller: verás **Apuntes de OneNote**. El enlace a la carpeta privada y el botón Importar ahora aparecerán cuando esté configurado. No pulses Publicar hasta que revises los apuntes.

## 2. Preparar OneNote

En la aplicación de escritorio de Windows, abre o crea con tu cuenta personal el bloc **PCE Interactive Learning** (exactamente ese nombre). Solo se exporta ese bloc y únicamente las páginas dentro de grupos de secciones por asignatura y las secciones `Y12` o `Y13` directamente dentro del grupo.

```
PCE Interactive Learning
  Física (grupo de secciones)
    Y12 (sección)
      Campo gravitatorio (página)
    Y13 (sección)
  Biología
    Y12
    Y13
  Química
    Y12
    Y13
  Matemáticas II
    Y12
    Y13
  Matemáticas CCSS
    Y12
    Y13
```

Para probar, basta con un grupo `Física`, una sección `Y12` y una página manuscrita de prueba. En OneNote, haz clic derecho en el espacio de las secciones para crear un **Nuevo grupo de secciones**. No guardes notas privadas de alumnos en el bloc PCE.

## 3. Conectar Windows

- Instala [Google Drive para ordenadores](https://support.google.com/a/users/answer/13022292?hl=es) si no lo tienes. Inicia sesión con **la misma cuenta de Google** que utiliza el Taller.
- En el Explorador de archivos, abre Google Drive → Mi unidad y localiza `PCE OneNote - Entrada privada` (creada en el paso 1). Espera a que aparezca tras sincronizar.
- Descarga los dos archivos de esta carpeta GitHub con el botón **Download raw file** de cada página: [Sincronizar-OneNote.ps1](Sincronizar-OneNote.ps1) e [Iniciar-OneNote.cmd](Iniciar-OneNote.cmd). Guárdalos juntos en una carpeta local, por ejemplo Documentos → PCE OneNote. Si Windows marcó los archivos como descargados de Internet, revisa su contenido y usa Propiedades → Desbloquear para esos archivos concretos si aparece esa opción. No cambies la política global de ejecución de PowerShell.
- Haz doble clic en `Iniciar-OneNote.cmd`. Elige **exactamente** la carpeta `PCE OneNote - Entrada privada` dentro de Google Drive cuando aparezca el selector. El sincronizador recuerda esa ruta en tu equipo (no guarda claves).
- Deja abierta la ventana de PowerShell mientras escribes. Cada 2 minutos revisa el bloc y exporta las páginas nuevas o modificadas. El ordenador necesita estar encendido, con OneNote de escritorio y el acceso a Drive funcionando. Para detenerlo, cierra la ventana o pulsa Ctrl+C. Puedes volver a iniciarlo cuando quieras.

Si necesitas cambiar la carpeta, abre PowerShell desde donde descargaste el script y ejecuta `./Sincronizar-OneNote.ps1 -ChooseFolder`. La opción `-Once` comprueba y exporta una vez, sin dejar un proceso en funcionamiento.

## 4. Prueba completa

1. Escribe una fórmula de prueba con la Gaomon en una página de Física/Y12.
2. Espera al mensaje `Exportado` en la ventana de PowerShell. En Drive deben aparecer un PDF y su ficha JSON (ambos con nombre técnico; no los borres ni edites).
3. Cuando Google Drive termine de sincronizar, entra en Taller → Apuntes de OneNote → Importar ahora (o espera al activador). Actualiza la lista de borradores y abre el nuevo borrador.
4. Comprueba que se ven los trazos y fórmulas, añade un ejercicio y guarda en Drive. Corrige o amplía la página en OneNote y vuelve a sincronizar: el PDF se actualiza sin eliminar el ejercicio. Si el mismo borrador estaba abierto durante la importación, vuelve a abrirlo antes de seguir guardando. El control de versiones existente evita sobrescribir una edición concurrente.
5. Publica manualmente cuando esté listo; actualizar el PDF en Drive **no** actualiza una lección ya publicada hasta que pulses Actualizar lección publicada.

## Límites y privacidad

- Cada PDF debe pesar hasta 2 MB, límite actual del Taller. Divide páginas extensas en varias. El borrador completo tiene el límite anterior de 9 MB. El PDF conserva la apariencia de la exportación de OneNote, no es texto editable y la paginación puede variar.
- La revisión de Windows es cada 2 min; Google Drive debe sincronizar y el proceso del Taller se ejecuta cada 10 min. No es instantáneo. La exportación solo funciona mientras el sincronizador está abierto en Windows.
- No se importan automáticamente otros blocs, secciones no configuradas ni páginas fuera de ellas. Borrar una página de OneNote no elimina su PDF ni el borrador; para evitar pérdidas, elimina o archiva manualmente las copias que ya no quieras.
- El identificador de cada página permite mantener un borrador por página. Si eliminas o duplicas el PDF vinculado dentro del Taller, la importación avisa en vez de sobreescribirlo. No cambies manualmente los nombres de los pares PDF/JSON de la carpeta de entrada.
- En el Taller puedes pausar la importación automática sin borrar apuntes. El botón Importar ahora sigue disponible. Cierra también el sincronizador en Windows si quieres detener las exportaciones.
- La integración no requiere registrar una aplicación Microsoft ni exponer tu cuenta. Usa la sesión local de OneNote y el cliente de Google Drive. No compartas la carpeta privada de entrada ni la carpeta de borradores.
- El código del servidor se ha comprobado con pruebas simuladas (nueva página, actualización, duplicados, conservación de ejercicios y archivos desincronizados). La automatización COM de OneNote debe validarse en tu instalación de Windows con la página de prueba antes de usarla para todos los apuntes.

Referencia oficial: [Interfaz de aplicación de OneNote](https://learn.microsoft.com/office/client-developer/onenote/application-interface-onenote) y [enumeraciones](https://learn.microsoft.com/en-us/office/client-developer/onenote/enumerations-onenote-developer-reference).
