// the page side of the Forum and of the shell's lockdown, in jsdom: the shell's gate (shown when the site says so and
// nobody is logged in, login and sign-up driving the shell's own commands, the terms version quoted back), the forced
// autorun after a login, the desktop's launcher narrowed to the lockdown's tiles, and the forum's shared helpers
// (the call line, wiki text drawn with HTML neutered, rich text to wiki text and back, times).
// usage: node test-forum-page.js <repo root>      (the repo is CyborgShell with forum/ at its root) needs jsdom (NODE_PATH)
// ES5

var g_fs = require('fs');
var g_path = require('path');
var JSDOM = require('jsdom').JSDOM;

var g_strShellDir = process.argv[2];
var g_strForumDir = g_strShellDir;
var g_intPassed = 0;
var g_intFailed = 0;

function check(blnCondition_a, strName_a, strDetail_a)
{
	if (blnCondition_a) { g_intPassed++; console.log('  PASS  ' + strName_a); }
	else { g_intFailed++; console.log('  FAIL  ' + strName_a + '\n        ' + strDetail_a); }
}

function slice(strSource_a, strFrom_a, strTo_a)
{
	var intFrom = strSource_a.indexOf(strFrom_a);
	var intTo = strSource_a.indexOf(strTo_a, intFrom);
	if ((intFrom < 0) || (intTo < 0)) { throw new Error('not found: ' + strFrom_a + ' .. ' + strTo_a); }
	return strSource_a.substring(intFrom, intTo);
}

console.log('Forum: the page side (the shell\'s gate and lockdown, the desktop\'s launcher, the forum helpers)');

// ---- the shell: gate, forced autorun, terms metadata
function testShell()
{
	var strSource = g_fs.readFileSync(g_path.join(g_strShellDir, 'js', 'cyborgShell.js'), 'utf8').replace(/\r\n/g, '\n');
	var objWindow = new JSDOM('<!DOCTYPE html><html><body><div id="ge-clidesktop"><div id="ge-clicontainer"></div></div></body></html>', { runScripts: 'outside-only', url: 'http://forum.example/index.php' }).window;
	var strJQuery = g_fs.readFileSync(g_path.join(g_strShellDir, '3p', 'jquery-2.2.4.min.js'), 'utf8');
	var T = null;

	objWindow.eval(strJQuery);
	objWindow.g_objCyborgShellConfig = { nopasswords: false, lockdown: { autorun: 'run d:desktop.js', gate: true, terms: true, desktop: {} } };
	objWindow.eval('var m_blnLocalStorageAvailable = true; var m_objContainer = $("#ge-clicontainer"); var m_blnShowStartupText = true; var m_objThis = { isFunction: function(f) { return typeof f === "function"; } };\n' +
		slice(strSource, '\tvar m_COOKIENAME = ', '\tvar m_FILENUMBERWIDTH') +
		'var m_strAutorun = "run browser-own.js"; var m_strTermsVersion = ""; var m_blnLockdownRan = false;\n' +
		'var g_arrCommands = []; var g_arrPosted = []; var g_strCookie = ""; var g_objNext = { error: "", content: "", message: "" };\n' +
		'function getCookie(n) { return g_strCookie; }\nfunction setCookie(n, v, d) { g_strCookie = v; }\nfunction deleteCookie(n) { g_strCookie = ""; }\n' +
		'function processCommand(s) { g_arrCommands.push(s); }\nfunction startsWith(s, p) { return String(s).indexOf(p) === 0; }\nfunction str_replace(s, a, b) { return String(s).split(a).join(b); }\n' +
		'function zwtGet() { return ""; }\nfunction zwtSet(t) { }\nfunction zwtSessionGet(k) { return ""; }\nfunction zwtSessionSet(k, v) { }\nfunction zwtGo(u) { }\nfunction cmdValidateCookie(b) { g_arrCommands.push("validatecookie " + g_strCookie); cbValidateCookie(g_strCookie.length > 0 ? { error: "" } : { error: "no" }); }\n' +
		'function handleServerCommands(s, n, cb, a, b, c) { g_arrCommands.push(s); if (cb) { cb(g_objNext); } }\n' +
		'function postJSON(c, p, cb) { g_arrPosted.push({ command: c, parameters: p }); cb(JSON.stringify({ error: "", message: "", content: "", actions: [] })); }\n' +
		slice(strSource, '\tfunction escapeHTML(str_a)', '\tfunction findEventByName(') +
		slice(strSource, "\t// ---- a locked-down site's gate", '\tfunction getFormValue(') +
		slice(strSource, "\t// ---- a locked-down site (inc-lockdown.php, through the page config)", '\tfunction loadFile(') +
		slice(strSource, '\tfunction serverCommand(', '\tfunction scrollContainer(') +
		slice(strSource, '\tfunction cbLogin(objResponse_a)', '\tfunction cbSpaces(') +
		slice(strSource, '\tfunction cbValidateCookie(objResponse_a)', '\tfunction processCommand(') +
		'window.T = { commands: g_arrCommands, posted: g_arrPosted, gateShow: gateShow, gateHide: gateHide, cbValidateCookie: cbValidateCookie, serverCommand: serverCommand, next: function(o) { g_objNext = o; }, cookie: function() { return g_strCookie; }, setCookie: function(c) { g_strCookie = c; }, terms: function() { return m_strTermsVersion; } };');
	T = objWindow.T;

	// nobody logged in: the gate, not the browser's own autorun
	T.cbValidateCookie({ error: 'You are not currently logged in.' });
	check(objWindow.document.getElementById('ge-gate') !== null, 'a gated site with no login shows the gate');
	check(T.commands.indexOf('run browser-own.js') < 0, 'the browser\'s own autorun is not run on a locked-down site', JSON.stringify(T.commands));
	check(T.commands.indexOf('terms') >= 0, 'the gate asks the server for the terms', JSON.stringify(T.commands));
	check(objWindow.$('#ge-gate .ge-gatepass').length === 1, 'with passwords on, a password field');

	// a login through the gate
	T.commands.length = 0;
	T.next({ error: 'Invalid login.', devicekey: '' });
	objWindow.$('#ge-gate .ge-gateuser').val('fay');
	objWindow.$('#ge-gate .ge-gatepass').val('secret12');
	objWindow.$('#ge-gate .ge-gateloginbutton').trigger('click');
	check((T.commands[0] === 'login fay secret12') && (objWindow.$('#ge-gate .ge-gatemessage').text() === 'Invalid login.'), 'the gate drives the login command and shows the server\'s error', JSON.stringify(T.commands) + ' ' + objWindow.$('#ge-gate .ge-gatemessage').text());
	T.commands.length = 0;
	T.next({ error: '', devicekey: 'dev-1' });
	objWindow.$('#ge-gate .ge-gateloginbutton').trigger('click');
	check((T.cookie() === 'dev-1') && (objWindow.document.getElementById('ge-gate') === null), 'a good login sets the device cookie and takes the gate away', T.cookie());
	check(T.commands.indexOf('run d:desktop.js') >= 0, 'and the site\'s autorun runs', JSON.stringify(T.commands));
	T.commands.length = 0;
	T.cbValidateCookie({ error: '' });
	check(T.commands.indexOf('run d:desktop.js') < 0, 'the autorun runs once per login, not on every cookie check', JSON.stringify(T.commands));

	// sign-up: the terms must be ticked, and their version goes in the metadata of every request after
	T.setCookie('');
	T.gateShow();
	objWindow.$('#ge-gate .ge-gateterms').attr('data-version', 'abc123');
	objWindow.$('#ge-gate .ge-gatenewuser').val('ned');
	objWindow.$('#ge-gate .ge-gatenewalias').val('Ned');
	objWindow.$('#ge-gate .ge-gatenewpass').val('secret12');
	objWindow.$('#ge-gate .ge-gatenewpass2').val('secret12');
	T.commands.length = 0;
	objWindow.$('#ge-gate .ge-gatesignupbutton').trigger('click');
	check((T.commands.length === 0) && (objWindow.$('#ge-gate .ge-gatemessage').text().indexOf('terms') >= 0), 'sign-up without the terms ticked goes nowhere', JSON.stringify(T.commands) + ' ' + objWindow.$('#ge-gate .ge-gatemessage').text());
	objWindow.$('#ge-gate .ge-gateaccept').prop('checked', true);
	T.next({ error: '', devicekey: 'dev-2' });
	objWindow.$('#ge-gate .ge-gatesignupbutton').trigger('click');
	check((T.commands[0] === 'register ned secret12 Ned') && (T.commands[1] === 'login ned secret12') && (T.terms() === 'abc123'), 'sign-up registers with the terms version held, then logs in', JSON.stringify(T.commands) + ' ' + T.terms());
	check(/arrMetadata\.push\(\{ "name" : "terms", "value" : m_strTermsVersion \}\)/.test(strSource), 'the terms version goes in the request metadata (postJSONServer)');

	// serverCommand: the command line split as the shell splits it, the content carried
	T.posted.length = 0;
	T.serverCommand('app forum thread abc 2', '{"x":1}', function() { });
	check((T.posted[0].command === 'app') && (T.posted[0].parameters.p1 === 'forum') && (T.posted[0].parameters.p2 === 'thread') && (T.posted[0].parameters.p3 === 'abc') && (T.posted[0].parameters.r === '2') && (T.posted[0].parameters.content === '{"x":1}'), 'serverCommand posts p1..p3, the remainder and the content', JSON.stringify(T.posted[0]));
}

// ---- the desktop: the launcher's list under the lockdown
function testDesktop()
{
	var strSource = g_fs.readFileSync(g_path.join(g_strShellDir, 'home', 'desktop', 'desktop.js'), 'utf8').replace(/\r\n/g, '\n');
	var objWindow = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'outside-only' }).window;
	var arrTitles = [];
	var intI = 0;

	objWindow.g_objCyborgShellConfig = { lockdown: { desktop: { tiles: ['YouTube', 'Settings', 'Exit'], table: false, terminal: false, open: ['forum-home'] } } };
	objWindow.eval('var m_EDITORICON = "", m_YOUTUBEICON = "", m_ROBOTICON = "", m_GRIDICON = "", m_CUBESICON = "", m_DEMOICON = "", m_WIKIICON = "", m_WORDICON = "", m_TASKSICON = "", m_BUILDERICON = "", m_PACKAGESICON = "", m_USERSICON = "", m_TERMINALICON = "", m_CONFIGICON = "", m_SETTINGSICON = "", m_SHUTDOWNICON = "";\n' +
		'var m_objAvailable = { builder: true, games: true, demos: true, tasker: true }; var m_arrContainerApplications = [{ title: "Forum", form: "ForumForm", parameters: { space: "forum", id: "forum-home" }, icon: "", category: "" }]; var m_arrProductionApplications = []; var m_arrHiddenTiles = ["Wiki"];\n' +
		'var api = { desktop: { isFunction: function(f) { return typeof f === "function"; }, openApplication: function(f, o, u, p) { g_arrOpened.push(f); } } }; var g_arrOpened = [];\n' +
		'function isChildTab() { return false; }\nfunction findRootUser() { return { id: "root", orientation: "^" }; }\n' +
		slice(strSource, '\tvar m_arrApplicationList = [', '\tvar m_strCLIDesktopStyles') +
		'var m_blnLockdownOpened = false;\n' +
		slice(strSource, '\tfunction launcherList()', '\tfunction isChildTab(') +
		'window.T = { list: launcherList, open: lockdownOpenTiles, opened: g_arrOpened };');

	var arrList = objWindow.T.list();
	for (intI = 0; intI < arrList.length; intI++) { if (!arrList[intI].heading) { arrTitles.push(arrList[intI].title); } }
	check(arrTitles.join(',') === 'Forum,YouTube,Settings,Exit', 'the launcher keeps the listed desktop tiles and every installed application; Table Setup and Terminal are gone', arrTitles.join(','));
	objWindow.T.open();
	objWindow.T.open();
	check((objWindow.T.opened.length === 1) && (objWindow.T.opened[0] === 'ForumForm'), 'the lockdown\'s "open" tile opens once as the desktop comes up', JSON.stringify(objWindow.T.opened));
}

// ---- the forum helpers (forumcommon.js): the call line, wiki text made safe for a wiki field, attachments as links, times
function testForum()
{
	var strCommon = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forumcommon.js'), 'utf8');
	var objWindow = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'outside-only', url: 'http://forum.example/index.php' }).window;
	var arrCalls = [];
	var objAPI = null;
	var strWiki = '';

	objWindow.eval(strCommon);
	objAPI = {
		serverCommand: function(strLine_a, strContent_a, cb_a) { arrCalls.push({ line: strLine_a, content: strContent_a }); cb_a({ error: '', message: '', content: '{"ok":true}' }); },
		parseJSON: function(s) { return JSON.parse(s); },
		isFunction: function(f) { return typeof f === 'function'; }
	};

	objWindow.forumCall(objAPI, 'thread', 'abc', '3', null, function(objData_a, strError_a) { check(objData_a.ok === true && strError_a === '', 'forumCall decodes the reply\'s JSON content'); });
	check(arrCalls[0].line === 'app forum thread abc 3' && arrCalls[0].content === '', 'forumCall builds the command line: app forum <op> <p3> <r>', arrCalls[0].line);
	objWindow.forumCall(objAPI, 'search', '', '', { words: 'two words' }, function() { });
	check(arrCalls[1].line === 'app forum search -' && arrCalls[1].content === '{"words":"two words"}', 'words travel in the content, never on the line', arrCalls[1].line);
	var objListContent = objWindow.forumListContent({ parameters: [{ name: 'offset', value: '20' }, { name: 'limit', value: '10' }, { name: 'search', value: 'abc' }, { name: 'order', value: '[{"fieldname":"TITLE","ascending":false}]' }] }, 25);
	check(JSON.stringify(objListContent) === '{"offset":20,"limit":10,"search":"abc","order":[{"fieldname":"TITLE","ascending":false}]}' && JSON.stringify(objWindow.forumListContent(null, 25)) === '{"offset":0,"limit":25,"search":"","order":[]}', 'a list\'s request becomes the server\'s list content (offset, limit, search, order); none: the first page', JSON.stringify(objListContent));
	var objListResponse = objWindow.forumListResponse({ items: [1, 2], offset: 10, limit: 2, total: 13 }, ['F'], [['a'], ['b']], ['O']);
	check(JSON.stringify(objListResponse.control) === '{"offset":10,"limit":2,"total":13,"more":true}' && objListResponse.data.length === 2 && objListResponse.fields[0] === 'F' && objListResponse.operations[0] === 'O', 'the server\'s page becomes the list\'s response: its control (offset, limit, total, more), rows, columns, toolbar', JSON.stringify(objListResponse.control));

	strWiki = objWindow.forumSafeWiki("'''bold''' <script>alert(1)</script> <code>a < b</code>");
	check(strWiki === "'''bold''' &lt;script&gt;alert(1)&lt;/script&gt; <code>a < b</code>", 'HTML in a post is made text for the wiki field; the wiki\'s code tags kept and what is in them left to the wiki (which makes text of it)', strWiki);
	check(objWindow.forumSafeWiki('<code>a &lt; b</code> &lt;i&gt;') === '<code>a < b</code> &lt;i&gt;', 'a post as the server keeps it (brackets already neutered) draws its code as it was written', objWindow.forumSafeWiki('<code>a &lt; b</code> &lt;i&gt;'));
	check(objWindow.FORUM_FILEURL === 'http://forum.example/index.php?commandline=app%20forum%20file&p1=forum&p2=file&p3=', 'the file URL is the page\'s own index.php, absolute, so the wiki field fetches pictures from the forum', objWindow.FORUM_FILEURL);
	strWiki = objWindow.forumAttachmentsWiki([{ guid: '0123456789abcdef0123456789abcdef', name: 'notes [v2].txt', size: 2048, kind: 'txt' }]);
	check(strWiki.indexOf('[http://forum.example/index.php?commandline=app%20forum%20file&p1=forum&p2=file&p3=0123456789abcdef0123456789abcdef|notes v2.txt (2 KB)]') >= 0, 'attachments become wiki links to the file operation, the name cleaned of the wiki\'s own characters', strWiki);
	check(objWindow.forumWhen('2000-01-01 00:00:00').length > 0 && objWindow.forumWhen('not a date') === 'not a date', 'times read as people read them; an odd value is shown as it is');
	check(objWindow.forumSize(2097152) === '2 MB' && objWindow.forumSize(2048) === '2 KB', 'sizes');

	// the thread window's contract (4 Dec): a lister of its posts like every other lister - search, pages, the
	// operations in the lister's toolbar; a post is read in a window of its own (ForumReadForm), one per post. No
	// folding sections, no reading pane under the list
	var strThread = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forumthreadform.js'), 'utf8').replace(/\r\n/g, '\n');
	var strThreads = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forumthreadsform.js'), 'utf8').replace(/\r\n/g, '\n');
	var strRead = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forumreadform.js'), 'utf8').replace(/\r\n/g, '\n');
	var strApp = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'app.php'), 'utf8');
	var arrOps = (strThread.match(/\{ code: '(THREAD|POST)-[A-Z]+', caption: /g) || []).map(function(str_a) { return str_a.replace(/^\{ code: '/, '').replace(/', caption: $/, ''); });
	check(/api\.listForm\(m_strFormID, 'ge-fhlist', \{\n\t\t\t\tlisttype: 'LIST',\n\t\t\t\tflow: 'PAGED',\n\t\t\t\tallowsearch: true,/.test(strThread) && /forumCall\(api, 'thread', m_strThread, '', objContent_a,/.test(strThread), 'thread: its posts are a lister (paged, with search)');
	// paging (5 Dec): every list asks the server for its page - never every row - and a thread's list holds no texts:
	// a post is fetched whole when it is read, quoted or edited
	var strMessages = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forummessagesform.js'), 'utf8').replace(/\r\n/g, '\n');
	var strMembers = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forummembersform.js'), 'utf8').replace(/\r\n/g, '\n');
	var strBoards = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forumform.js'), 'utf8').replace(/\r\n/g, '\n');
	// column widths (5 Dec): every forum list says how wide its columns are (the lister's width on a field), leaving one
	// column per list - the one that is read - to take what is left
	var fnFields = function(str_a) { return str_a.split('function fields()')[1].split('\n\t}\n')[0]; };
	var arrLists = [fnFields(strBoards), fnFields(strThread), fnFields(strThreads).split('if (m_strSearch.length > 0)')[0], fnFields(strThreads).split('if (m_strSearch.length > 0)')[1], fnFields(strMessages), fnFields(strMembers)].map(function(str_a)
	{
		var arrShown = (str_a.match(/\{ code: '[A-Z]+', caption: [^\n]*visible: true[^\n]*\}/g) || []);
		return arrShown.length + ':' + arrShown.filter(function(strField_a) { return !/width: '\d+%'/.test(strField_a); }).length;
	});
	// members: 5 columns for everyone, and 2 more a keeper alone is given (Connected by, Last connected)
	check(arrLists.join(',') === '4:1,4:1,4:1,5:1,5:1,7:1', 'every forum list sets its column widths, one column left to take the rest', arrLists.join(','));
	check(/if \(g_objForumSettings\.keeper === true\)\n\t\t\{\n[^}]*code: 'CONNECTEDBY', caption: 'Connected by'[^}]*\}\);\n[^}]*code: 'LASTCONNECTED', caption: 'Last connected'/.test(strMembers) && /if \(g_objForumSettings\.keeper === true\)\n\t\t\t\{\n\t\t\t\tarrRow\.push\(objMember\.connectedby \|\| ''\);/.test(strMembers), 'members: Connected by and Last connected are columns and cells a keeper alone gets');
	check(!/listRendererLocalData/.test(strThread + strThreads + strMessages + strMembers + strBoards), 'no forum list pages in the browser: boards, threads, thread, search, messages, members and contacts all ask the server for their page');
	check(/strHTML \+= '<\/div>';\n\t\t\/\/ who wrote it[^\n]*\n\t\tstrHTML \+= '<div class="gs-formstatus ge-formstatus ge-frstatus"><\/div>';\n\t\tstrHTML \+= '<div class="gs-formfill">/.test(strRead), 'post window: who and when is a line of the form above the post - the toolbar holds buttons only');
	check(!/'all'/.test(strThread + strThreads + strMessages + strMembers) && !/excerpt\(/.test(strThread) && /m_arrPosts\[intI\]\.excerpt\]/.test(strThread) && /forumCall\(api, 'post', m_strThread, '', \{ post: objPost_a\.guid \},/.test(strThread) && (strThread.match(/whole\(objPost(_a)?, function\(objWhole_a\)/g) || []).length === 3, 'thread: the server pages; its rows are each post\'s start (excerpt), a post fetched whole to read, quote or edit');
	check([strBoards, strThread, strThreads, strMessages, strMembers].every(function(str_a) { return /forumListContent\(objRequest_a, m_objContent\.limit\)/.test(str_a) && /initialData: forumListResponse\(objData_a, fields\(\), rows\(\), operations\(\)\),/.test(str_a); }), 'boards, threads, thread, messages, members and contacts: the list\'s request goes to the server (offset, limit, search, order)');
	check(arrOps.join(',') === 'THREAD-CLOSE,POST-OPEN,POST-REPLY,POST-QUOTE,POST-EDIT,POST-REMOVE,POST-REPORT,THREAD-LOCK,THREAD-PIN,THREAD-REMOVE', 'thread: the lister\'s toolbar is Close, Open, Reply, Quote, Edit, Remove, Report, Lock, Pin, Remove thread', arrOps.join(','));
	check(!/ge-fhreading|ge-fhform|collapsible: true/.test(strThread) && /api\.openApplicationForm\(m_objThis, 'ForumReadForm',/.test(strThread) && /cbOnDblClick: function\(arrRow_a, strID_a\)\n\t\t\t\t\{\n\t\t\t\t\tm_strSelected = String\(arrRow_a\[0\]\);\n\t\t\t\t\ttoolbarState\(\);\n\t\t\t\t\tread\(selected\(\)\);/.test(strThread) && /this\.Form_allowMultipleInstances = function\(\)\n\t\{\n\t\treturn true;\n\t\};/.test(strRead), 'thread: no folding sections and no split window - Open or a double tap opens the post in a window of its own, one per post');
	check(/\.prop\('disabled', !enabledFor\(objPost, 'EDIT'\)\)/.test(strThread) && !/\.hide\(\)/.test(strThread) && /\(m_objRights\[m_arrButtons\[intI\]\.right\] === true\) \? '' : ' disabled="disabled"'/.test(strRead) && /<button type="button" class="btn btn-primary ge-frclose">Close<\/button>/.test(strRead), 'thread and post windows: what the member may not do is dimmed, never hidden; the post window\'s toolbar is Close, Reply, Quote, Edit, Remove, Report');
	check(/first: \(objItem\.board === 'system'\)/.test(strThreads) && /return \(m_objParameters\.first === true\) \? 'first' : 'last';/.test(strThread), 'a System board thread opens with its first post picked (the first language), any other its newest');
	check(/\{ code: 'TITLE', caption: 'Thread', type: 'STRING', visible: true, sortable: true, width: '50%' \},\n\t\t\t\{ code: 'POSTS', caption: 'Posts',/.test(strThreads) && !/Started by/.test(strThreads.split("if (m_strSearch.length > 0)")[0].split('function fields')[1]) && /arrResult\.push\(\[objItem\.guid, flags\(objItem\) \+ objItem\.title, String\(objItem\.posts\), objItem\.lastby, forumWhen\(objItem\.updated\)\]\);/.test(strThreads), 'threads lister: Thread, Posts, Last by, Last activity - Started by is not shown (4 Dec)');
	// right-to-left (4 Dec): a change of direction is a control in the text (a line  - - rtl - - ); what follows is a
	// div wearing the shell's own class, rtlo - the heading before it and the text after it each read right
	objWindow.eval(g_fs.readFileSync(g_path.join(g_strForumDir, 'js', 'cyborgWiki.js'), 'utf8') + '\nwindow.cyborgWikiToHtml = cyborgWikiToHtml;');
	var strTurned = objWindow.cyborgWikiToHtml('=Arabic=\n\n- - rtl - -\nabc !llehS\n- - ltr - -\nplain again', '', '', []);
	check(/^<span class="gscw-heading gecw-heading">Arabic<\/span>.*<div class="gscw-rtl gecw-rtl rtlo">abc !llehS<\/div><div class="gscw-ltr gecw-ltr">plain again<\/div>$/.test(strTurned) && (strTurned.indexOf('- - rtl') < 0), 'wiki: a line  - - rtl - -  makes what follows a div of the shell\'s rtlo class, a line  - - ltr - -  turns back; the control itself is not drawn', strTurned);
	check(objWindow.cyborgWikiToHtml('no control here', '', '', []) === 'no control here', 'wiki: text with no control in it is drawn as before', objWindow.cyborgWikiToHtml('no control here', '', '', []));
	check(/\(in_array\(\$arrLanguages\[\$intI\], \$g_arrRTLLanguages\) \? "- - rtl - -\\n" : ''\)/.test(strApp), 'right-to-left: the System board\'s pages in a right-to-left language have the control after their heading');
	check(/\.gscw-rtl\.rtlo,\s*\.gscw-rtl\.rtlo \* \{\s*direction: rtl;\s*unicode-bidi: bidi-override;/.test(g_fs.readFileSync(g_path.join(g_strForumDir, 'css', 'formRenderer.css'), 'utf8').replace(/\r\n/g, '\n')), 'right-to-left: rtlo on the wiki\'s div lays every character right to left, as the shell lays its output');
	// the post form's text is the text editor control in rich mode (4 Dec): a post stays wiki text - drawn into the
	// editor by forumWikiToRich, read back by forumRichToWiki
	var strPostForm = g_fs.readFileSync(g_path.join(g_strForumDir, 'forum', 'forumpostform.js'), 'utf8').replace(/\r\n/g, '\n');
	var strRenderer = g_fs.readFileSync(g_path.join(g_strForumDir, 'js', 'formRenderer.js'), 'utf8').replace(/\r\n/g, '\n');
	var objBox = objWindow.document.createElement('div');
	var strBack = '';
	var strStarted = "=Title=\nPlain '''bold''' words &lt;b&gt; R&amp;D\n\n* one\n* two '''strong'''\n\nafter\n- - - -\n# first\n# second\n[https://example.com/a|a link]\n<code>if (a < b) { }</code>\n[[Image:0123456789abcdef0123456789abcdef|pic.png]]";
	check(/type: 'texteditor', mode: 'RICH', name: 'TEXT'/.test(strPostForm) && !/multilinetextbox|PREVIEW|Text_onInput/.test(strPostForm) && /\{ name: 'textEditor', url: 'desktop:textEditor\.js' \}/.test(strPostForm), 'post form: the text is written in the text editor control in rich mode (no text box, no markup hint, no preview)', '');
	check(/operations: objField\.operations \|\| \[\]/.test(strRenderer) && /cbOnOperation: objField\.cbOnOperation \|\| null/.test(strRenderer) && /allowformatting: !!objField\.allowformatting/.test(strRenderer), 'formRenderer hands a texteditor field\'s operations and formatting on to the control', '');
	check((strPostForm.match(/\{ code: '[A-Z]+', caption: /g) || []).length === 9 && /var strText = forumRichToWiki\(editorElement\(\)\[0\]\);/.test(strPostForm) && /setValue\(forumWikiToRich\(strText\)\)/.test(strPostForm) && /document\.execCommand\('insertText', false, strText\)/.test(strPostForm), 'post form: nine buttons of the editor\'s own; the post read back as wiki text when sent; what is pasted goes in as plain text', '');
	objBox.innerHTML = objWindow.forumWikiToRich(strStarted);
	strBack = objWindow.forumRichToWiki(objBox);
	check(strBack === strStarted.replace(/&lt;/g, '<').replace(/&gt;/g, '>'), 'rich text: a post drawn into the editor and read back is the same wiki text (heading, bold, lists, rule, link, code, picture, a blank line)', JSON.stringify(strBack));
	objBox.innerHTML = '<h1>A heading</h1><div>Plain then <b>bold words </b>and <strong>more</strong></div><div><br></div><div><ul><li>one</li><li><b>two</b></li></ul><div>after the list</div></div><div><hr id="null">after the rule</div><h2>Sub</h2><pre>x = 1;\ny = 2;</pre><div><a href="https://example.com/p">here</a> <a href="javascript:alert(1)">bad</a><img src="https://other.example/x.png" alt="outside"><script>alert(2)</script></div>';
	strBack = objWindow.forumRichToWiki(objBox);
	check(strBack === "=A heading=\nPlain then '''bold words''' and '''more'''\n\n* one\n* '''two'''\nafter the list\n- - - -\nafter the rule\n==Sub==\n<code>x = 1;\ny = 2;</code>\n[https://example.com/p|here] bad", 'rich text: what a browser makes of typing and the buttons (h1, div lines, b, ul, hr, pre, a) comes back as wiki text; a link that is not http(s) is its words, a picture from outside and a script are left out', JSON.stringify(strBack));
	objBox.innerHTML = 'Tom &amp; Jerry &lt;i&gt;';
	check(objWindow.forumRichToWiki(objBox) === 'Tom &amp; Jerry <i>', 'rich text: an ampersand typed stays an ampersand when the post is drawn', objWindow.forumRichToWiki(objBox));
	objBox.innerHTML = objWindow.forumWikiToRich('=Arabic=\n- - rtl - -\ncba\n- - ltr - -\nplain');
	strBack = objWindow.forumRichToWiki(objBox);
	check(strBack === '=Arabic=\n- - rtl - -\ncba\n- - ltr - -\nplain', 'rich text: a change of direction in a post survives an edit', JSON.stringify(strBack));
}

testShell();
testDesktop();
testForum();

console.log('\n' + g_intPassed + ' passed, ' + g_intFailed + ' failed');
process.exitCode = (g_intFailed > 0) ? 1 : 0;
