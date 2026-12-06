ECHO OFF

REM bundle.bat - the page's files concatenated into bundles, one request each instead of one per file.
REM Run it AFTER obfuscateminify-runme.bat: the in-house bundle is made of the minified files that build writes.
REM The in-house script comes as two bundles so MINIFIED in inc-env.php still chooses, as it does file by file:
REM   js\bundle.js      in-house script, the sources as written, in page order (startup last)
REM   js\bundle.min.js  the same files minified (the .min.js files)
REM   3p\bundle3p.js    third-party script, as shipped by its authors (jQuery)
REM   css\bundle.css    in-house style (cyborgBootstrap and cyborgUI first: the page's base look)
REM There is no third-party style any more: css\cyborgBootstrap.css and css\cyborgUI.css (with js\cyborgUI.js) took
REM the place of Bootstrap, jQuery UI and its rotatable on the page.
REM Not bundled: the scripts that make the connection (assets, trits, zoscii, jsconnect) - they are fetched
REM in the clear and readable before there is a session - and the desktop's forms (d\).
REM To serve the bundles: system\assets.json as docs\assets-bundled.json.example has it.
REM A file added to the page goes in here too, in its place. tests\test-assets.js checks each bundle on disk
REM is exactly these files in this order.

REM cyborg unicorn developed components (script), as written
CALL inc-deletebundle.bat ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\cyborgUI.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\lss.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\cyborgShell_API.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\cyborgShell.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\formRenderer.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\listRenderer.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\cyborgWiki.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\formRecord.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\mapLayers.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\mapProviders.js ..\..\js\bundle.js
CALL inc-appendbundle.bat ..\..\js\startup.js ..\..\js\bundle.js

REM cyborg unicorn developed components (script), minified
CALL inc-deletebundle.bat ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\cyborgUI.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\lss.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\cyborgShell_API.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\cyborgShell.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\formRenderer.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\listRenderer.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\cyborgWiki.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\formRecord.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\mapLayers.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\mapProviders.min.js ..\..\js\bundle.min.js
CALL inc-appendbundle.bat ..\..\js\startup.min.js ..\..\js\bundle.min.js

REM 3rd party tools (script) with their own copyrights
CALL inc-deletebundle.bat ..\..\3p\bundle3p.js
CALL inc-appendbundle.bat ..\..\3p\jquery-2.2.4.min.js ..\..\3p\bundle3p.js

REM cyborg unicorn developed components (style)
CALL inc-deletebundle.bat ..\..\css\bundle.css
CALL inc-appendbundle.bat ..\..\css\cyborgBootstrap.css ..\..\css\bundle.css
CALL inc-appendbundle.bat ..\..\css\cyborgUI.css ..\..\css\bundle.css
CALL inc-appendbundle.bat ..\..\css\shell.css ..\..\css\bundle.css
CALL inc-appendbundle.bat ..\..\css\formRenderer.css ..\..\css\bundle.css
CALL inc-appendbundle.bat ..\..\css\listRenderer.css ..\..\css\bundle.css
