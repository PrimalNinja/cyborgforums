// tests/forum/forum-smoke.js - the Forum end to end in a headless browser: the real page (index.php under php -S on a
// copy of this repo - CyborgShell with forum/ at its root and system/lockdown.json in place), the gate, a sign-up with the terms, the desktop coming up with
// the Forum window opened by the lockdown, a thread started with wiki markup, a reply, the Messages window with a
// message sent to a second member. Needs node + playwright (chromium) and php. Run from the forum project:
//   node tests/forum/forum-smoke.js
// Writes tests/forum/forum-smoke.png (what the window looks like) when it gets that far.
// (c) 2026 Cyborg Unicorn Pty Ltd.

var g_path = require('path');
var g_fs = require('fs');
var g_os = require('os');
var g_childProcess = require('child_process');
var g_playwright = require('playwright');

var PORT = 8801;
var g_intT0 = 0;
var g_strSessionBefore = '';
var g_strRootDir = g_path.join(__dirname, '..', '..');
var g_intPassed = 0;
var g_intFailed = 0;
var g_objServer = null;
var g_strWork = '';


function check(blnOk_a, strWhat_a, strDetail_a)
{
	if (blnOk_a) { g_intPassed++; console.log('  PASS  ' + strWhat_a); }
	else { g_intFailed++; console.log('  FAIL  ' + strWhat_a + '\n        ' + strDetail_a); }
}

function copyDir(strFrom_a, strTo_a)
{
	g_childProcess.execSync('mkdir -p "' + strTo_a + '" && (cd "' + strFrom_a + '" && tar cf - --exclude=./tests --exclude=./3p/traineddata --exclude=./node --exclude=./home/desktop/node_modules --exclude=./.git .) | (cd "' + strTo_a + '" && tar xf -)');
}

function startSite()
{
	g_strWork = g_fs.mkdtempSync(g_path.join(g_os.tmpdir(), 'forum-smoke-'));
	copyDir(g_strRootDir, g_path.join(g_strWork, 'site'));
	g_objServer = g_childProcess.spawn('php', ['-S', '127.0.0.1:' + PORT, '-t', g_path.join(g_strWork, 'site')], { stdio: 'ignore' });
}

function stopSite()
{
	if (g_objServer) { g_objServer.kill(); }
	if (g_strWork.length > 0) { g_childProcess.execSync('rm -rf "' + g_strWork + '"'); }
}

function wait(intMs_a)
{
	return new Promise(function(fnResolve_a) { setTimeout(fnResolve_a, intMs_a); });
}

// two key pictures for a member (random bytes are as good as a JPEG's data to the scheme), written beside the site
function pictures(strUser_a)
{
	var arrResult = [g_path.join(g_strWork, strUser_a + '-1.jpg'), g_path.join(g_strWork, strUser_a + '-2.jpg')];

	g_fs.writeFileSync(arrResult[0], require('crypto').randomBytes(60000));
	g_fs.writeFileSync(arrResult[1], require('crypto').randomBytes(150000));

	return arrResult;
}

function putPictures(objPage_a, arrPictures_a)
{
	return objPage_a.setInputFiles('#ge-gate .ge-gateslot[data-slot="0"] .ge-gateslotfile', arrPictures_a[0])
	.then(function() { return objPage_a.setInputFiles('#ge-gate .ge-gateslot[data-slot="1"] .ge-gateslotfile', arrPictures_a[1]); })
	.then(function() { return objPage_a.waitForFunction(function() { return document.querySelector('#ge-gate .ge-gatemessage').textContent.length > 0 && !/Securing/.test(document.querySelector('#ge-gate .ge-gatemessage').textContent); }, null, { timeout: 90000 }); });
}

// a picture put in through a toolbar button (the browser's file picker)
function choose(objPage_a, strButton_a, strFile_a)
{
	return Promise.all([objPage_a.waitForEvent('filechooser', { timeout: 90000 }), objPage_a.click(strButton_a)]).then(function(arrResults_a) { return arrResults_a[0].setFiles(strFile_a); });
}

// the desktop's dialog: its words, and OK pressed
function dialog(objPage_a)
{
	var strWords = '';
	return objPage_a.waitForSelector('.ge-dtdialog .ge-dtdialog-ok', { timeout: 90000 })
	.then(function() { return objPage_a.evaluate(function() { return document.querySelector('.ge-dtdialog').textContent; }); })
	.then(function(strText_a) { strWords = strText_a; return objPage_a.click('.ge-dtdialog .ge-dtdialog-ok'); })
	.then(function() { return strWords; });
}

function buttons(objPage_a)
{
	return objPage_a.evaluate(function()
	{
		var arrButtons = document.querySelectorAll('#ge-gate .ge-gatebuttons button');
		var arrResult = [];
		var intI = 0;
		for (intI = 0; intI < arrButtons.length; intI++) { arrResult.push(arrButtons[intI].textContent + (arrButtons[intI].disabled ? ':dim' : ':on')); }
		return arrResult.join(' ');
	});
}

// a member registered through the key gate (two pictures, a login name, the terms) and in
function signUp(objPage_a, strUser_a)
{
	return objPage_a.goto('http://127.0.0.1:' + PORT + '/index.php').then(function() { return objPage_a.waitForSelector('#ge-gate .ge-gatekeyregister', { timeout: 120000 }); })
	.then(function() { return objPage_a.waitForFunction(function() { return document.querySelector('#ge-gate .ge-gateterms') && document.querySelector('#ge-gate .ge-gateterms').getAttribute('data-version'); }, null, { timeout: 90000 }); })
	.then(function() { return putPictures(objPage_a, pictures(strUser_a)); })
	.then(function() { return objPage_a.fill('#ge-gate .ge-gatekeyuser', strUser_a); })
	.then(function() { return objPage_a.check('#ge-gate .ge-gateaccept'); })
	.then(function() { return objPage_a.click('#ge-gate .ge-gatekeyregister'); })
	.then(function() { return objPage_a.waitForFunction(function() { return document.getElementById('ge-gate') === null; }, null, { timeout: 120000 }); });
}

function run(objBrowser_a)
{
	var strUser = 'fay' + Date.now().toString(36);
	var arrPictures = [];
	var arrChat = [];
	var strSignatureFile = '';
	var strUser2 = 'ned' + Date.now().toString(36);
	var objContext = null;
	var objPage = null;
	var arrErrors = [];
	var arrByAddress = [];

	return objBrowser_a.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 }).then(function(objContext_a)
	{
		objContext = objContext_a;
		return objContext.newPage();
	}).then(function(objPage_a)
	{
		objPage = objPage_a;
		objPage.on('pageerror', function(objError_a) { arrErrors.push(String(objError_a && objError_a.message)); });
		objPage.on('request', function(objRequest_a) { var strUrl = objRequest_a.url(); if ((strUrl.indexOf('data:') !== 0) && (strUrl.indexOf('blob:') !== 0) && (strUrl.split('?')[0] !== 'http://127.0.0.1:' + PORT + '/index.php')) { arrByAddress.push(objRequest_a.method() + ' ' + strUrl.replace('http://127.0.0.1:' + PORT, '')); } });
		return objPage.goto('http://127.0.0.1:' + PORT + '/index.php');
	}).then(function() { g_intT0 = Date.now(); return objPage.waitForSelector('#ge-gate', { timeout: 90000 }); })
	.then(function() { console.log('  TIME to the gate: ' + ((Date.now() - g_intT0) / 1000).toFixed(1) + ' s'); })
	.then(function()
	{
		check(true, 'the page opens on the gate, not the terminal');
		return objPage.evaluate(function() { return { stored: window.sessionStorage.getItem('jsconnect') !== null, active: (typeof window.jsconnectActive === 'function') && window.jsconnectActive() }; });
	}).then(function(objSealed_a)
	{
		check(!objSealed_a.stored && objSealed_a.active, 'the page handshook (jsconnect) before the gate: requests are sealed, and the session is in the page\'s memory only (nothing in sessionStorage)', JSON.stringify(objSealed_a));
		return objPage.evaluate(function() { return document.querySelector('#ge-gate .ge-gateterms') ? document.querySelector('#ge-gate .ge-gateterms').textContent : ''; });
	}).then(function(strTerms_a)
	{
		return wait(1500).then(function() { return objPage.evaluate(function() { return document.querySelector('#ge-gate .ge-gateterms') ? document.querySelector('#ge-gate .ge-gateterms').textContent : ''; }); });
	}).then(function(strTerms_a)
	{
		check(strTerms_a.indexOf('Be nice') >= 0, 'the terms are shown at sign-up', strTerms_a.substring(0, 60));
		// the second member first (someone to message), in their own context
		return objContext.browser().newContext({ viewport: { width: 1200, height: 800 } }).then(function(objOther_a)
		{
			return objOther_a.newPage().then(function(objOtherPage_a) { return signUp(objOtherPage_a, strUser2).then(function() { return objOther_a.close(); }); });
		});
	}).then(function() { return buttons(objPage); })
	.then(function(strButtons_a)
	{
		check(strButtons_a === 'Log in:dim Register:dim Save signature:dim Password:on', 'the key gate: Log in, Register and Save signature are there but dimmed until there are pictures; Password for accounts that have one', strButtons_a);
		return objPage.evaluate(function() { return document.querySelector('#ge-gate .ge-gateslot[data-slot="2"]').className.indexOf('ge-gatedim') >= 0 && document.querySelectorAll('#ge-gate .ge-gateslot').length === 3; });
	}).then(function(blnSlots_a)
	{
		check(blnSlots_a, 'two picture slots and the saved-signature slot (dimmed until there are pictures)');
		arrPictures = pictures(strUser);
		return putPictures(objPage, arrPictures);
	}).then(function() { return buttons(objPage); })
	.then(function(strButtons_a)
	{
		check(strButtons_a === 'Log in:dim Register:on Save signature:dim Password:on', 'two pictures this browser has no login for: Register comes on, Log in stays dimmed', strButtons_a);
		return objPage.fill('#ge-gate .ge-gatekeyuser', strUser);
	}).then(function() { return objPage.click('#ge-gate .ge-gatekeyregister'); })
	.then(function() { return wait(500); })
	.then(function() { return objPage.evaluate(function() { return document.querySelector('#ge-gate .ge-gatemessage').textContent; }); })
	.then(function(strMessage_a)
	{
		check(strMessage_a.indexOf('terms') >= 0, 'registering without the terms ticked is stopped on the page', strMessage_a);
		return objPage.check('#ge-gate .ge-gateaccept');
	}).then(function()
	{
		return Promise.all([objPage.waitForEvent('download', { timeout: 120000 }), objPage.click('#ge-gate .ge-gatekeyregister')]);
	}).then(function(arrResults_a)
	{
		strSignatureFile = g_path.join(g_strWork, 'saved.signature');
		check(arrResults_a[0].suggestedFilename() === strUser + '.signature', 'registering offers the signature to save (' + arrResults_a[0].suggestedFilename() + ')', '');
		return arrResults_a[0].saveAs(strSignatureFile);
	}).then(function() { return objPage.waitForFunction(function() { return document.getElementById('ge-gate') === null; }, null, { timeout: 120000 }); })
	.then(function() { return objPage.evaluate(function() { return window.localStorage.getItem('cyborgshell.lss') || ''; }); })
	.then(function(strKept_a)
	{
		check(g_fs.statSync(strSignatureFile).size === 2048, 'the saved signature is the configured 2048 bytes', '');
		check(strKept_a.length > 1000 && strKept_a.indexOf(strUser) < 0 && strKept_a.indexOf(g_fs.readFileSync(strSignatureFile).toString('base64').slice(0, 40)) < 0, 'the browser keeps the login under the pictures: neither the name nor the signature shows in what it holds', String(strKept_a.length));
		check(g_fs.readdirSync(g_path.join(g_strWork, 'site', 'system', 'keystore')).length === 2, 'the key store holds one record per member', '');
		// how each member connected (5 Dec): they came through the gate with their pictures, over the sealed connection
		var arrConnected = g_fs.readdirSync(g_path.join(g_strWork, 'site', 'users')).map(function(strFile_a) { return JSON.parse(g_fs.readFileSync(g_path.join(g_strWork, 'site', 'users', strFile_a), 'utf8')); }).filter(function(objUser_a) { return (objUser_a.connected !== undefined); }).map(function(objUser_a) { return objUser_a.connected.connection + '/' + objUser_a.connected.provedby; });
		check((arrConnected.length === 2) && (arrConnected.join(',') === 'dh/keys,dh/keys'), 'each member\'s account says how they connected: the exchange (dh), proved by keys', arrConnected.join(','));
		check(true, 'registering with the terms accepted logs in and the gate goes');
		// the Forum window the lockdown opens: the boards lister, its toolbar the actions
		return objPage.waitForSelector('.ge-fblist .ge-list-row[data-id="general"]', { timeout: 120000 });
	}).then(function()
	{
		check(true, 'the desktop comes up and the lockdown opens the Forum window: the boards lister with General');
		return objPage.evaluate(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-fblist .ge-operation')).map(function(objButton_a) { return objButton_a.textContent.trim() + (objButton_a.disabled ? '-' : '+'); }); });
	}).then(function(arrOps_a)
	{
		check(arrOps_a.join(',') === 'Open-,Search+', 'a member\'s board actions: Open (dimmed until a row is picked) and Search; the keeper\'s Add / Edit / Remove are not theirs', arrOps_a.join(','));
		return objPage.click('.ge-fblist .ge-list-row[data-id="general"]');
	}).then(function() { return objPage.click('.ge-fblist .ge-operation-BOARD-OPEN'); })
	.then(function() { return objPage.waitForSelector('.ge-ftlist .ge-operation-THREAD-ADD', { timeout: 90000 }); })
	.then(function()
	{
		return objPage.evaluate(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-ftlist .ge-operation')).map(function(objButton_a) { return objButton_a.textContent.trim() + (objButton_a.disabled ? '-' : '+'); }); });
	}).then(function(arrOps_a)
	{
		check(arrOps_a.join(',') === 'Add+,Open-,Remove-', 'Open opens the board\'s threads in a window of its own: Add first, the row actions dimmed', arrOps_a.join(','));
		return objPage.click('.ge-ftlist .ge-operation-THREAD-ADD');
	}).then(function() { return objPage.waitForSelector('.ge-fpform .ge-field-POST__TITLE', { timeout: 90000 }); })
	.then(function()
	{
		return objPage.evaluate(function() { return { save: document.querySelector('.ge-fptoolbar .ge-rfsave').disabled, close: document.querySelector('.ge-fptoolbar .ge-rfclose') !== null, attach: document.querySelector('.ge-fptoolbar .ge-fpattach') !== null }; });
	}).then(function(objToolbar_a)
	{
		check(objToolbar_a.save && objToolbar_a.close && objToolbar_a.attach, 'Add opens the post form: the toolbar at the top with Close, Post dimmed until something is written, Attach', JSON.stringify(objToolbar_a));
		return objPage.fill('.ge-fpform .ge-field-POST__TITLE', 'Hello from the smoke test');
	}).then(function() { return objPage.waitForSelector('.ge-fpform .ge-texteditor-rich', { timeout: 90000 }); })
	// the text is written in the text editor control (rich mode), with its own buttons: bold, then a list
	.then(function() { return objPage.click('.ge-fpform .ge-texteditor-rich'); })
	.then(function() { return objPage.keyboard.type('First post with '); })
	.then(function() { return objPage.click('.ge-fpform .ge-texteditor-op-BOLD'); })
	.then(function() { return objPage.keyboard.type('bold'); })
	.then(function() { return objPage.click('.ge-fpform .ge-texteditor-op-BOLD'); })
	.then(function() { return objPage.keyboard.type(' and <script>alert(1)</script>'); })
	.then(function() { return objPage.keyboard.press('Enter'); })
	.then(function() { return objPage.click('.ge-fpform .ge-texteditor-op-LIST'); })
	.then(function() { return objPage.keyboard.type('one'); })
	.then(function() { return objPage.keyboard.press('Enter'); })
	.then(function() { return objPage.keyboard.type('two'); })
	.then(function() { return objPage.waitForFunction(function() { return !document.querySelector('.ge-fptoolbar .ge-rfsave').disabled; }, null, { timeout: 5000 }); })
	.then(function()
	{
		return objPage.evaluate(function()
		{
			var objEditor = document.querySelector('.ge-fpform .ge-texteditor-rich');
			return { html: objEditor.innerHTML, scripts: objEditor.querySelectorAll('script').length, boxes: document.querySelectorAll('.ge-fpform textarea, .ge-fpform .gecr-wiki').length,
				buttons: Array.prototype.slice.call(document.querySelectorAll('.ge-fpform .ge-texteditor-toolbar button')).map(function(objButton_a) { return objButton_a.textContent.trim(); }).join(','), wiki: forumRichToWiki(objEditor) };
		});
	}).then(function(objEditor_a)
	{
		check((objEditor_a.buttons.indexOf('B,Heading,Subheading,Normal,List,Numbered,Link,Code,Rule') === 0) && (objEditor_a.boxes === 0), 'the post\'s text is the text editor control in rich mode with its own buttons: no text box, no markup hint, no preview', JSON.stringify(objEditor_a));
		check((/<b>bold<\/b>/.test(objEditor_a.html)) && (/<li>one<\/li>/.test(objEditor_a.html)) && (objEditor_a.scripts === 0) && (objEditor_a.wiki === "First post with '''bold''' and <script>alert(1)</script>\n* one\n* two"), 'what is typed looks as the post will: bold and a list made with the buttons, a script tag typed is text; read back it is wiki text', JSON.stringify(objEditor_a));
		return objPage.click('.ge-fptoolbar .ge-rfsave');
	}).then(function() { return objPage.waitForSelector('.ge-fhlist .ge-list-row', { timeout: 90000 }); })
	.then(function() { return objPage.dblclick('.ge-fhlist .ge-list-row'); })
	.then(function() { return objPage.waitForSelector('.ge-frform .gecr-wiki', { timeout: 90000 }); })
	.then(function()
	{
		return objPage.evaluate(function()
		{
			var objText = document.querySelector('.ge-frform .gecr-wiki');
			return { html: objText ? objText.innerHTML : '', scripts: document.querySelectorAll('.ge-frform script').length, sections: document.querySelectorAll('.ge-fhcontent .gecr-section').length, panes: document.querySelectorAll('.ge-fhreading, .ge-fhform').length,
				reader: Array.prototype.slice.call(document.querySelectorAll('.ge-frtoolbar button')).map(function(objButton_a) { return objButton_a.textContent.trim() + (objButton_a.disabled ? '-' : '+'); }),
				rows: Array.prototype.slice.call(document.querySelectorAll('.ge-fhlist .ge-list-row')).map(function(objRow_a) { return Array.prototype.map.call(objRow_a.children, function(objCell_a) { return objCell_a.textContent.trim(); }).join('|') + (/gscr-list-row-selected/.test(objRow_a.className) ? ' (picked)' : ''); }),
				search: document.querySelectorAll('.ge-fhlist .ge-list-search').length, folds: document.querySelectorAll('.ge-fhcontent .gecr-section-collapsible, .ge-fhcontent .gecr-collapsed').length,
				toolbar: Array.prototype.slice.call(document.querySelectorAll('.ge-fhlist .ge-operation')).map(function(objButton_a) { return objButton_a.textContent.trim() + (objButton_a.disabled ? '-' : '+'); }),
				rule: Array.prototype.slice.call(document.querySelectorAll('.ge-frform hr')).filter(function(objRule_a) { return window.getComputedStyle(objRule_a).position === 'fixed'; }).length,
				status: document.querySelector('.ge-fhstatus').textContent };
		});
	}).then(function(objThread_a)
	{
		check((objThread_a.html.indexOf('gecw-bold') >= 0) && (objThread_a.html.indexOf('<li>one</li>') >= 0) && (objThread_a.scripts === 0) && (objThread_a.html.indexOf('&lt;script&gt;') >= 0), 'Post opens the thread window; a double tap on the post\'s row opens it in a window of its own: drawn as a wiki field, the script tag text', objThread_a.html);
		check((objThread_a.rows.length === 1) && /^#1\|/.test(objThread_a.rows[0]) && (objThread_a.search === 1) && (objThread_a.folds === 0) && (objThread_a.panes === 0), 'the thread is a lister like every other (4 Dec): a row per post (#, by, when, the start of the post) with the lister\'s search - no folding sections, no reading pane', objThread_a.rows.join(' ## ') + ' search=' + objThread_a.search + ' folds=' + objThread_a.folds + ' panes=' + objThread_a.panes);
		check(objThread_a.toolbar.join(',') === 'Close+,Open+,Reply+,Quote+,Edit+,Remove-,Report-,Lock-,Pin-,Remove thread+', 'the thread\'s toolbar is the lister\'s: Close, Open, Reply, then for the post picked Quote and Edit (the author\'s), Remove (the first post) and Report (own post) dimmed, Lock and Pin dimmed (not a keeper), Remove thread for the author', objThread_a.toolbar.join(','));
		check(objThread_a.reader.join(',') === 'Close+,Reply+,Quote+,Edit+,Remove-,Report-', 'the post\'s own window: Close, Reply, Quote, Edit for its author; Remove (the first post) and Report (own post) dimmed', objThread_a.reader.join(','));
		check(objThread_a.rule === 0, 'a rule in a post (- - - -) is a line in the post, not one fixed across the window', String(objThread_a.rule));
		return objPage.click('.ge-frtoolbar .ge-frclose').then(function() { return objPage.click('.ge-fhlist .ge-operation-POST-REPLY'); });
	}).then(function() { return objPage.waitForSelector('.ge-fpform .ge-texteditor-rich', { timeout: 90000 }); })
	.then(function() { return objPage.fill('.ge-fpform .ge-texteditor-rich', 'A reply from the same member'); })
	.then(function() { return objPage.waitForFunction(function() { return !document.querySelector('.ge-fptoolbar .ge-rfsave').disabled; }, null, { timeout: 5000 }); })
	.then(function() { return objPage.click('.ge-fptoolbar .ge-rfsave'); })
	.then(function() { return objPage.waitForFunction(function() { return document.querySelectorAll('.ge-fhlist .ge-list-row').length === 2; }, null, { timeout: 90000 }); })
	.then(function()
	{
		check(true, 'Reply posts through the post form and the thread\'s list shows two posts');
		return objPage.evaluate(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-ftlist .ge-list-row')).filter(function(objRow_a) { return objRow_a.getAttribute('data-id'); }).length; });
	}).then(function(intRows_a)
	{
		check(intRows_a === 1, 'the threads lister behind it has the thread (told by the thread window)', String(intRows_a));
		return objPage.screenshot({ path: g_path.join(__dirname, 'forum-smoke.png') });
	}).then(function()
	{
		// the Messages window, opened through the launcher's tile the way a member would
		return objPage.evaluate(function() { var objIcon = document.querySelector('.ge-applauncher, .ge-applauncher-icon, [title="Applications"]'); if (objIcon) { objIcon.click(); } return !!objIcon; });
	}).then(function(blnLauncher_a)
	{
		return wait(600).then(function() { return objPage.evaluate(function()
		{
			var arrTiles = Array.prototype.slice.call(document.querySelectorAll('.ge-applauncher-tile'));
			var arrTitles = arrTiles.map(function(objTile_a) { return objTile_a.getAttribute('title'); });
			var objMessages = arrTiles.filter(function(objTile_a) { return objTile_a.getAttribute('title') === 'Messages'; })[0];
			if (objMessages) { objMessages.click(); }
			return arrTitles;
		}); });
	}).then(function(arrTitles_a)
	{
		check((arrTitles_a.indexOf('Messages') >= 0) && (arrTitles_a.indexOf('YouTube') >= 0) && (arrTitles_a.indexOf('Table Setup') < 0) && (arrTitles_a.indexOf('Terminal') < 0) && (arrTitles_a.indexOf('Text Editor') < 0), 'the launcher: the forum\'s tiles and YouTube, Settings, Exit; no Table Setup, Terminal or Text Editor', arrTitles_a.join(','));
		return objPage.waitForSelector('.ge-fmlist .ge-operation-MSG-ADD', { timeout: 90000 });
	}).then(function()
	{
		return objPage.evaluate(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-fmlist .ge-operation')).map(function(objButton_a) { return objButton_a.textContent.trim(); }); });
	}).then(function(arrOps_a)
	{
		check(arrOps_a.join(',') === 'Add,Open,Remove,Report,Sent', 'the Messages lister: Add first, Open, Remove, Report, Sent', arrOps_a.join(','));
		return objPage.click('.ge-fmlist .ge-operation-MSG-ADD');
	}).then(function() { return objPage.waitForSelector('.ge-fpform .ge-field-POST__TO', { timeout: 90000 }); })
	.then(function() { return objPage.fill('.ge-fpform .ge-field-POST__TO', strUser2); })
	.then(function() { return objPage.fill('.ge-fpform .ge-field-POST__SUBJECT', 'Hi Ned'); })
	.then(function() { return objPage.fill('.ge-fpform .ge-texteditor-rich', 'A message from the smoke test'); })
	.then(function() { return objPage.waitForFunction(function() { return !document.querySelector('.ge-fptoolbar .ge-rfsave').disabled; }, null, { timeout: 5000 }); })
	.then(function() { return objPage.click('.ge-fptoolbar .ge-rfsave'); })
	.then(function() { return objPage.waitForFunction(function() { return document.querySelectorAll('.ge-fmlist .ge-list-row[data-id]').length > 0 && Array.prototype.slice.call(document.querySelectorAll('.ge-fmlist .ge-list-row')).some(function(objRow_a) { return objRow_a.textContent.indexOf('Hi Ned') >= 0; }); }, null, { timeout: 90000 }); })
	.then(function()
	{
		check(true, 'a message sent shows in Sent');
		// ---- a secured message: two pictures of its own, encoded on the page, an address list on the server
		return objPage.click('.ge-fmlist .ge-operation-MSG-ADD');
	}).then(function() { return objPage.waitForSelector('.ge-fptoolbar .ge-fppic1', { timeout: 90000 }); })
	.then(function() { return objPage.evaluate(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-fptoolbar button')).map(function(objButton_a) { return objButton_a.textContent.trim() + (objButton_a.disabled ? ':dim' : ':on'); }).join(' ') + ' | ' + document.querySelector('.ge-fpsecurity').textContent.substring(0, 12); }); })
	.then(function(strBar_a)
	{
		check(strBar_a === 'Close:on Send:dim Attach:on Picture 1:on Picture 2:on Plain:dim | Not secured.', 'a new message: Picture 1, Picture 2 and Plain (dimmed) on the toolbar, and it says it is not secured', strBar_a);
		return choose(objPage, '.ge-fptoolbar .ge-fppic1', arrPictures[0]);
	}).then(function() { return choose(objPage, '.ge-fptoolbar .ge-fppic2', arrPictures[1]); })
	.then(function() { return dialog(objPage); })
	.then(function(strWords_a)
	{
		check(strWords_a.indexOf('login pictures') >= 0, 'the login pictures are refused for a chat, with the reason', strWords_a.substring(0, 80));
		arrChat = pictures(strUser + 'chat');
		return choose(objPage, '.ge-fptoolbar .ge-fppic1', arrChat[0]);
	}).then(function() { return choose(objPage, '.ge-fptoolbar .ge-fppic2', arrChat[1]); })
	.then(function() { return objPage.waitForFunction(function() { return document.querySelector('.ge-fpsecurity').textContent.indexOf('Secured') === 0; }, null, { timeout: 90000 }); })
	.then(function() { return objPage.evaluate(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-fptoolbar button')).map(function(objButton_a) { return objButton_a.textContent.trim() + (objButton_a.disabled ? ':dim' : ':on'); }).join(' '); }); })
	.then(function(strBar_a)
	{
		check(strBar_a === 'Close:on Send:dim Attach:dim Picture 1 (in):on Picture 2 (in):on Plain:on', 'two other pictures secure it: Attach dims (a secured message carries none), Plain comes on', strBar_a);
		return objPage.fill('.ge-fpform .ge-field-POST__TO', strUser2);
	}).then(function() { return objPage.fill('.ge-fpform .ge-field-POST__SUBJECT', 'Secret plan'); })
	.then(function() { return objPage.fill('.ge-fpform .ge-texteditor-rich', 'Meet at the old oak'); })
	.then(function() { return objPage.screenshot({ path: g_path.join(__dirname, 'forum-secured.png') }); })
	.then(function() { return objPage.waitForFunction(function() { return !document.querySelector('.ge-fptoolbar .ge-rfsave').disabled; }, null, { timeout: 5000 }); })
	.then(function() { return objPage.click('.ge-fptoolbar .ge-rfsave'); })
	.then(function() { return objPage.waitForFunction(function() { return Array.prototype.slice.call(document.querySelectorAll('.ge-fmlist .ge-list-row')).some(function(objRow_a) { return objRow_a.textContent.indexOf('Secured message') >= 0; }); }, null, { timeout: 90000 }); })
	.then(function()
	{
		var strDir = g_path.join(g_strWork, 'site', 'system', 'forum', 'messages');
		var strAll = '';
		g_fs.readdirSync(strDir).filter(function(strMember_a) { return g_fs.statSync(g_path.join(strDir, strMember_a)).isDirectory(); }).forEach(function(strMember_a)
		{
			g_fs.readdirSync(g_path.join(strDir, strMember_a)).forEach(function(strFile_a) { strAll += g_fs.readFileSync(g_path.join(strDir, strMember_a, strFile_a), 'utf8'); });
		});
		check(strAll.indexOf('"secured":true') >= 0 && strAll.indexOf('Secret plan') < 0 && strAll.indexOf('old oak') < 0, 'what the server keeps of it has neither the subject nor the text', '');
		return objPage.click('.ge-fmlist .ge-list-row:has-text("Secured message")');
	}).then(function() { return objPage.click('.ge-fmlist .ge-operation-MSG-OPEN'); })
	.then(function() { return objPage.waitForSelector('.ge-fgform', { timeout: 90000 }); })
	.then(function() { return objPage.evaluate(function() { return document.querySelector('.ge-fgform').textContent; }); })
	.then(function(strShown_a)
	{
		check(strShown_a.indexOf('Meet at the old oak') >= 0 && strShown_a.indexOf('Secret plan') >= 0, 'opened on the page that holds the pictures, it reads at once: subject and text', strShown_a.substring(0, 200));
		return objPage.click('.ge-fgcontent .ge-fgclose');
	}).then(function()
	{
		// back on the same browser, logged out: the two pictures (in the other order) bring the login back
		return objContext.clearCookies();
	}).then(function() { return objPage.evaluate(function() { return window.g_objJsconnect ? window.g_objJsconnect.session : ''; }); })
	.then(function(strSession_a) { g_strSessionBefore = strSession_a; return objPage.goto('http://127.0.0.1:' + PORT + '/index.php'); })
	.then(function() { return objPage.waitForSelector('#ge-gate .ge-gatekeylogin', { timeout: 120000 }); })
	.then(function() { return objPage.evaluate(function() { return { session: window.g_objJsconnect ? window.g_objJsconnect.session : '', stored: window.sessionStorage.getItem('jsconnect') !== null }; }); })
	.then(function(objNow_a)
	{
		// the same tab, loaded again: nothing was kept, so the page exchanged again and holds a different session
		check((g_strSessionBefore.length === 32) && (objNow_a.session.length === 32) && (objNow_a.session !== g_strSessionBefore) && !objNow_a.stored, 'loading the page again in the same tab exchanges again: a new session, none kept', g_strSessionBefore + ' -> ' + JSON.stringify(objNow_a));
	})
	.then(function() { return putPictures(objPage, [arrPictures[1], arrPictures[0]]); })
	.then(function() { return objPage.evaluate(function() { return document.querySelector('#ge-gate .ge-gatemessage').textContent + '|' + document.querySelector('#ge-gate .ge-gatekeyuser').value; }); })
	.then(function(strShown_a)
	{
		check(strShown_a.indexOf('Welcome back') === 0 && strShown_a.split('|')[1] === strUser, 'the same pictures, either order, open the login this browser keeps: the name is shown', strShown_a);
		return buttons(objPage);
	}).then(function(strButtons_a)
	{
		check(strButtons_a === 'Log in:on Register:dim Save signature:on Password:on', 'now Log in and Save signature are on, Register dimmed', strButtons_a);
		return objPage.click('#ge-gate .ge-gatekeylogin');
	}).then(function() { return objPage.waitForFunction(function() { return document.getElementById('ge-gate') === null; }, null, { timeout: 120000 }); })
	.then(function()
	{
		check(true, 'Log in with the pictures alone: in, the gate goes');
		// the page is new: it holds no chat pictures now. The secured message waits for them
		return objPage.waitForSelector('.ge-fblist .ge-list-row[data-id="general"]', { timeout: 120000 });
	}).then(function() { return objPage.evaluate(function() { var objIcon = document.querySelector('.ge-applauncher, .ge-applauncher-icon, [title="Applications"]'); if (objIcon) { objIcon.click(); } return !!objIcon; }); })
	.then(function() { return wait(600); })
	.then(function() { return objPage.evaluate(function() { var arrTiles = Array.prototype.slice.call(document.querySelectorAll('.ge-applauncher-tile')).filter(function(objTile_a) { return objTile_a.getAttribute('title') === 'Messages'; }); if (arrTiles[0]) { arrTiles[0].click(); } return arrTiles.length; }); })
	.then(function() { return objPage.waitForSelector('.ge-fmlist .ge-operation-MSG-FOLDER', { timeout: 90000 }); })
	.then(function() { return objPage.click('.ge-fmlist .ge-operation-MSG-FOLDER'); })
	.then(function() { return objPage.waitForSelector('.ge-fmlist .ge-list-row:has-text("Secured message")', { timeout: 90000 }); })
	.then(function() { return objPage.click('.ge-fmlist .ge-list-row:has-text("Secured message")'); })
	.then(function() { return objPage.click('.ge-fmlist .ge-operation-MSG-OPEN'); })
	.then(function() { return objPage.waitForSelector('.ge-fgcontent .ge-fgpic1', { timeout: 90000 }); })
	.then(function() { return objPage.evaluate(function() { return document.querySelector('.ge-fgform').textContent.indexOf('This message is secured') >= 0 && document.querySelector('.ge-fgform').textContent.indexOf('old oak') < 0 && !document.querySelector('.ge-fgpic1').disabled && !document.querySelector('.ge-fgpic2').disabled; }); })
	.then(function(blnWaiting_a)
	{
		var arrWrong = pictures(strUser + 'wrong');
		check(blnWaiting_a, 'on a page without the pictures the message says it is secured and Picture 1 / Picture 2 are on');
		return choose(objPage, '.ge-fgcontent .ge-fgpic1', arrWrong[0]).then(function() { return choose(objPage, '.ge-fgcontent .ge-fgpic2', arrWrong[1]); });
	}).then(function() { return dialog(objPage); })
	.then(function(strWords_a)
	{
		check(strWords_a.indexOf('do not open') >= 0, 'two other pictures do not open it', strWords_a.substring(0, 80));
		return choose(objPage, '.ge-fgcontent .ge-fgpic1', arrChat[1]);		// the right two, the other way round
	}).then(function() { return choose(objPage, '.ge-fgcontent .ge-fgpic2', arrChat[0]); })
	.then(function() { return objPage.waitForFunction(function() { return document.querySelector('.ge-fgform').textContent.indexOf('Meet at the old oak') >= 0; }, null, { timeout: 90000 }); })
	.then(function() { return objPage.evaluate(function() { return document.querySelector('.ge-fgform').textContent.indexOf('Secret plan') >= 0 && document.querySelector('.ge-fgpic1').disabled; }); })
	.then(function(blnOpened_a)
	{
		check(blnOpened_a, 'the two pictures it was sent under, in either order, open it: subject and text, and the picture buttons dim');
		check(arrErrors.length === 0, 'no page errors on the way', arrErrors.join(' | '));
		check(arrByAddress.length === 0, 'every request the page made went to the one entry point (index.php): scripts, style sheets, the body, the forum', arrByAddress.slice(0, 12).join(' | '));
		return objContext.close();
	}).then(function()
	{
		// a browser that never saw this member, other pictures: the saved signature brings the login to it
		return objBrowser_a.newContext({ viewport: { width: 1200, height: 800 } });
	}).then(function(objFresh_a)
	{
		return objFresh_a.newPage().then(function(objFreshPage_a)
		{
			return objFreshPage_a.goto('http://127.0.0.1:' + PORT + '/index.php')
			.then(function() { return objFreshPage_a.waitForSelector('#ge-gate .ge-gatekeylogin', { timeout: 120000 }); })
			.then(function() { return putPictures(objFreshPage_a, pictures(strUser + 'other')); })
			.then(function() { return objFreshPage_a.evaluate(function() { return document.querySelector('#ge-gate .ge-gateslot[data-slot="2"]').className.indexOf('ge-gatedim') < 0; }); })
			.then(function(blnOn_a)
			{
				check(blnOn_a, 'a browser with no login for the pictures: the saved-signature slot comes on');
				return objFreshPage_a.setInputFiles('#ge-gate .ge-gateslot[data-slot="2"] .ge-gateslotfile', strSignatureFile);
			}).then(function() { return objFreshPage_a.waitForFunction(function() { return document.querySelector('#ge-gate .ge-gatekeyuser').value.length > 0; }, null, { timeout: 90000 }); })
			.then(function() { return objFreshPage_a.evaluate(function() { return document.querySelector('#ge-gate .ge-gatekeyuser').value; }); })
			.then(function(strName_a)
			{
				check(strName_a === strUser, 'the saved signature is checked with the server and the name comes back', strName_a);
				return objFreshPage_a.click('#ge-gate .ge-gatekeylogin');
			}).then(function() { return objFreshPage_a.waitForFunction(function() { return document.getElementById('ge-gate') === null; }, null, { timeout: 120000 }); })
			.then(function()
			{
				check(true, 'and Log in works there, under the new pictures');
				// Exit (5 Dec): on a site with a login gate the member is logged out and the page is back at the gate
				return objFreshPage_a.waitForFunction(function() { return document.querySelectorAll('.ge-fblist .ge-list-row').length > 0; }, null, { timeout: 120000 });
			}).then(function() { return objFreshPage_a.evaluate(function() { var objIcon = document.querySelector('.ge-applauncher, .ge-applauncher-icon, [title="Applications"]'); if (objIcon) { objIcon.click(); } return !!objIcon; }); })
			.then(function() { return wait(600); })
			.then(function() { return objFreshPage_a.evaluate(function() { var arrTiles = Array.prototype.slice.call(document.querySelectorAll('.ge-applauncher-tile')).filter(function(objTile_a) { return objTile_a.getAttribute('title') === 'Exit'; }); if (arrTiles[0]) { arrTiles[0].click(); } return arrTiles.length; }); })
			.then(function() { return objFreshPage_a.waitForSelector('.ge-dtdialog .ge-dtdialog-ok', { timeout: 30000 }); })
			.then(function() { return objFreshPage_a.click('.ge-dtdialog .ge-dtdialog-ok'); })
			.then(function() { return objFreshPage_a.waitForFunction(function() { return (document.getElementById('ge-gate') !== null) && (document.querySelectorAll('.ge-fblist').length === 0) && (window.location.href.indexOf('about:blank') < 0); }, null, { timeout: 120000 }); })
			.then(function() { return objFreshPage_a.context().cookies(); })
			.then(function(arrCookies_a)
			{
				check(arrCookies_a.filter(function(objCookie_a) { return (objCookie_a.name !== 'PHPSESSID') && (String(objCookie_a.value).length > 0); }).length === 0, 'Exit: the desktop goes, the member is logged out and the page is back at the login gate (not a blank page)', JSON.stringify(arrCookies_a.map(function(objCookie_a) { return objCookie_a.name; })));
				return objFresh_a.close();
			});
		});
	});
}

startSite();
wait(1200).then(function() { return g_playwright.chromium.launch(); }).then(function(objBrowser_a)
{
	return run(objBrowser_a).then(function() { return objBrowser_a.close(); }, function(objError_a)
	{
		check(false, 'the smoke ran to the end', String(objError_a && (objError_a.stack || objError_a.message || objError_a)));
		return objBrowser_a.close();
	});
}).then(function()
{
	stopSite();
	console.log('\n' + g_intPassed + ' passed, ' + g_intFailed + ' failed');
	process.exit((g_intFailed > 0) ? 1 : 0);
}, function(objError_a)
{
	stopSite();
	console.log('FAIL ' + String(objError_a && (objError_a.stack || objError_a)));
	process.exit(1);
});
