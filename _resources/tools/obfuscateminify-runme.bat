ECHO OFF

REM cyborg unicorn developed components
CALL inc-obfuscateminify ..\..\js\cyborgShell.js ..\..\js\cyborgShell.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\cyborgShell_API.js ..\..\js\cyborgShell_API.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\cyborgUI.js ..\..\js\cyborgUI.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\cyborgWiki.js ..\..\js\cyborgWiki.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\formRenderer.js ..\..\js\formRenderer.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\listRenderer.js ..\..\js\listRenderer.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\mapProviders.js ..\..\js\mapProviders.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\mapLayers.js ..\..\js\mapLayers.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\formRecord.js ..\..\js\formRecord.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\startup.js ..\..\js\startup.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\trits.js ..\..\js\trits.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\zoscii.js ..\..\js\zoscii.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\assets.js ..\..\js\assets.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\jsconnect.js ..\..\js\jsconnect.min.js copyright.txt
CALL inc-obfuscateminify ..\..\js\lss.js ..\..\js\lss.min.js copyright.txt

REM the desktop project (home\desktop) to the d: volume (d\); tools\build-desktop.bat does the same with Closure Compiler
CALL inc-obfuscateminify ..\..\home\desktop\cliform.js ..\..\d\cliform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\csapikeysform.js ..\..\d\csapikeysform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\csbundleform.js ..\..\d\csbundleform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\csbundlesform.js ..\..\d\csbundlesform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\csconfigform.js ..\..\d\csconfigform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\csserviceform.js ..\..\d\csserviceform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\cssettingform.js ..\..\d\cssettingform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\desktop.js ..\..\d\desktop.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\desktop_api.js ..\..\d\desktop_api.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\fileChooser.js ..\..\d\fileChooser.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\filelisterform.js ..\..\d\filelisterform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\settingsform.js ..\..\d\settingsform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\tablesetupsform.js ..\..\d\tablesetupsform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\textEditor.js ..\..\d\textEditor.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\texteditorform.js ..\..\d\texteditorform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\wikiform.js ..\..\d\wikiform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\youtubeform.js ..\..\d\youtubeform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\recordform.js ..\..\d\recordform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\recordlisterform.js ..\..\d\recordlisterform.js copyright.txt
CALL inc-obfuscateminify ..\..\home\desktop\youtubeplayerform.js ..\..\d\youtubeplayerform.js copyright.txt

ECHO ON

ECHO Finished obfuscating and minifying JS files