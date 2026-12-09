<?php
// app.php - the Forum's own server side, run by CyborgShell's "app forum <operation>" (cmdApp in inc-commands.php):
// forumCommand($strOperation_a, $strP3_a, $strR_a, $strContent_a) answers like any shell command (getResponseJSON),
// so the page handles the reply as it handles every reply. The content is a JSON object where an operation takes
// one; the answer's content is JSON text where it gives one. Words to search for travel in the content ({ words })
// since the command line is split on spaces.
//
// Everything lives under system/forum/ (not a volume: nobody reads or writes it but through here):
//   settings.json               the server's limits (attachment size and kinds, page size); absent = defaults below
//   boards.json                 the boards: [{ code, title, about }] - the maintainers set them (boardsave), a fresh
//                               site gets one board
//   threads/<board>/<guid>.json a thread's record: title, author, counts, locked / pinned, last post
//   posts/<thread>/<nnnnnn>.json one post, numbered in the thread; the text is wiki (CyborgWiki syntax), HTML neutered
//   attachments/<guid>          the bytes, <guid>.json their record (name, size, kind, owner, what they hang on)
//   messages/<userkey>/<guid>.json a member's messages, in and out (one copy each side)
//   contacts/<userkey>.json     the member's forum contacts: user keys
//   reports/<guid>.json         a post or message a member reported, for the maintainers
//
// The System board (code "system") is the forum's own and always listed last: members read it, only a maintainer
// starts a thread there, and the maintainers' board list cannot remove or replace it. Two threads in it are written
// from files and written again whenever those files change (forumEnsureSystem), pinned and locked:
//   "About, Privacy, Terms, Etiquette" - one post per language the shell's help has: About Cyborg Forums first
//                               (forum/pages/<language>/aboutforum.txt, the English one where a language has none),
//                               then the shell's pages (help/<language>/about.txt,
//                               privacy.txt, terms.txt, etiquette.txt joined in that order; English first); a file in
//                               forum/pages/<language>/ of the same name is used in place of the shell's, where the
//                               forum makes the shell's wording wrong
//   "What this forum is, and how to use it" - English only: forum/pages/technical-*.txt, one post each, in name order
//
// Who may do what: a member (a valid login) reads everything, writes their own threads, posts, messages, contacts,
// edits and removes their own posts; a maintainer (READONLY_MAINTAINERS, the site's keepers) also removes anyone's
// post or thread, locks and pins threads, sets the boards and reads the reports. Operations the shell's own
// commands do better are left to them: sign up (register, with the terms), log in, alias, about, password.
// Web-quality security: the login is the shell's; the forum trusts it and checks ownership on every write.
// PHP 5.4+, no extensions beyond the shell's own.
// (c) 2026 Cyborg Unicorn Pty Ltd.

define("FORUM_ATTACHMENTMAX", 2097152);		// bytes, unless settings.json says otherwise
define("FORUM_ATTACHMENTKINDS", "jpg,jpeg,png,gif,webp,txt,md,pdf,zip,mp3,json,csv");
define("FORUM_PAGESIZE", 25);
define("FORUM_LISTMAX", 200);		// the most rows a list asks for at once
define("FORUM_EXCERPTMAX", 200);		// characters of a post's start shown in its row
define("FORUM_TITLEMAX", 120);
define("FORUM_TEXTMAX", 32768);
define("FORUM_SUBJECTMAX", 120);
define("FORUM_SYSTEMBOARD", "system");
define("FORUM_SECUREDMAX", 262144);		// a secured message (the page encodes it under two pictures of the members' own): its text is an address list, base64, about 6 times what was written

// ---------------------------------------------------------------------------------------------------------------------
// the entry point
// ---------------------------------------------------------------------------------------------------------------------

function forumCommand($strOperation_a, $strP3_a, $strR_a, $strContent_a)
{
	$arrContent = json_decode($strContent_a, true);
	$strOperation = strtolower(trim($strOperation_a));
	$strP3_a = ($strP3_a === '-') ? '' : $strP3_a;		// the page sends '-' for no p3 (the command line is split on spaces)

	if (!is_array($arrContent))
	{
		$arrContent = array();
	}

	if ($strOperation == 'file')
	{
		// the bytes themselves, not JSON: an <img> or a download link fetches this (GET or POST)
		forumOpFile($strP3_a);
	}
	else if (!validLogin() || !validCurrentUser())
	{
		echo getResponseJSON("", ERR_LOGINNOTCURRENT, [ACTION_INVALIDATE], "");
	}
	else
	{
		forumEnsureDirs();
		switch ($strOperation)
		{
			case 'attach':			forumOpAttach($arrContent); break;
			case 'boards':			forumOpBoards($arrContent); break;
			case 'boardsave':		forumOpBoardSave($arrContent); break;
			case 'contactadd':		forumOpContact($arrContent, true); break;
			case 'contactremove':	forumOpContact($arrContent, false); break;
			case 'contacts':		forumOpContacts($arrContent); break;
			case 'deletemessage':	forumOpDeleteMessage($arrContent); break;
			case 'deletepost':		forumOpDeletePost($arrContent); break;
			case 'deletethread':	forumOpDeleteThread($arrContent); break;
			case 'edit':			forumOpEdit($arrContent); break;
			case 'lock':			forumOpThreadFlag($arrContent, 'locked'); break;
			case 'members':			forumOpMembers(isset($arrContent['words']) ? (string)$arrContent['words'] : $strR_a, $arrContent); break;
			case 'message':			forumOpMessage($strP3_a); break;
			case 'messages':		forumOpMessages($strP3_a, $arrContent); break;
			case 'newthread':		forumOpNewThread($arrContent); break;
			case 'pin':				forumOpThreadFlag($arrContent, 'pinned'); break;
			case 'post':			forumOpPost($strP3_a, $arrContent); break;
			case 'profile':			forumOpProfile($strP3_a); break;
			case 'reply':			forumOpReply($arrContent); break;
			case 'report':			forumOpReport($arrContent); break;
			case 'reports':			forumOpReports(); break;
			case 'search':			forumOpSearch(isset($arrContent['words']) ? (string)$arrContent['words'] : $strR_a, $arrContent); break;
			case 'send':			forumOpSend($arrContent); break;
			case 'settings':		forumOpSettings(); break;
			case 'thread':			forumOpThread($strP3_a, $arrContent); break;
			case 'threads':			forumOpThreads($strP3_a, $arrContent); break;
			default:
				echo getResponseJSON("", str_replace("%%COMMAND%%", "app forum " . $strOperation_a, ERR_COMMANDNOTDEFINED), [], "");
				break;
		}
	}
}

// ---------------------------------------------------------------------------------------------------------------------
// the operations (alphabetical)
// ---------------------------------------------------------------------------------------------------------------------

// an attachment uploaded ahead of the post it will hang on: { name, data (base64) } -> { guid, name, size, kind };
// held for its uploader until a post or message claims it
function forumOpAttach($arrContent_a)
{
	global $g_strUserKey;
	$arrSettings = forumSettings();
	$strName = isset($arrContent_a['name']) ? forumSafeName($arrContent_a['name']) : '';
	$strData = isset($arrContent_a['data']) ? (string)$arrContent_a['data'] : '';
	$strBytes = (strlen($strData) > 0) ? base64_decode($strData, true) : false;
	$strKind = (strpos($strName, '.') !== false) ? strtolower(substr($strName, strrpos($strName, '.') + 1)) : '';
	$arrKinds = array_map('trim', explode(',', strtolower($arrSettings['attachmentkinds'])));
	$strGuid = '';
	$arrRecord = null;

	if ((strlen($strName) == 0) || ($strBytes === false))
	{
		echo getResponseJSON("", ERR_PARAMETERSMISSING, [], "");
	}
	else if (!in_array($strKind, $arrKinds))
	{
		echo getResponseJSON("", "That kind of file is not accepted here (" . $arrSettings['attachmentkinds'] . ").", [], "");
	}
	else if (strlen($strBytes) > (int)$arrSettings['attachmentmax'])
	{
		echo getResponseJSON("", "That file is too big: the limit here is " . forumSize((int)$arrSettings['attachmentmax']) . ".", [], "");
	}
	else
	{
		$strGuid = forumGuid();
		$arrRecord = array('guid' => $strGuid, 'name' => $strName, 'size' => strlen($strBytes), 'kind' => $strKind, 'owner' => $g_strUserKey, 'created' => forumNow(), 'post' => '', 'message' => '');
		file_put_contents(forumDir('attachments') . $strGuid, $strBytes);
		forumWriteJSON(forumDir('attachments') . $strGuid . '.json', $arrRecord);
		echo getResponseJSON("", "", [], json_encode(forumAttachmentPublic($arrRecord)));
	}
}

// the boards, each with its thread count and last activity, a page of them as a list asks for it: content { offset,
// limit, search, order } (forumPage); { all: true } answers every board on one page (a keeper's add, edit or remove
// writes the whole list back)
function forumOpBoards($arrContent_a)
{
	$arrBoards = forumEnsureSystem();
	$arrResult = array();
	$intI = 0;
	$arrThreads = null;
	$strLast = '';
	$intJ = 0;

	for ($intI = 0; $intI < count($arrBoards); $intI++)
	{
		$arrThreads = forumThreadsOf($arrBoards[$intI]['code']);
		$strLast = '';
		for ($intJ = 0; $intJ < count($arrThreads); $intJ++)
		{
			if (strcmp($arrThreads[$intJ]['updated'], $strLast) > 0)
			{
				$strLast = $arrThreads[$intJ]['updated'];
			}
		}
		$arrResult[] = array('code' => $arrBoards[$intI]['code'], 'title' => $arrBoards[$intI]['title'], 'about' => $arrBoards[$intI]['about'], 'threads' => count($arrThreads), 'updated' => $strLast);
	}
	if (isset($arrContent_a['all']) && ($arrContent_a['all'] === true))
	{
		echo getResponseJSON("", "", [], json_encode(array('items' => $arrResult, 'offset' => 0, 'limit' => max(1, count($arrResult)), 'total' => count($arrResult))));
	}
	else
	{
		$arrResult = forumListOrder(forumListFilter($arrResult, $arrContent_a, array('title', 'about')), $arrContent_a, array('TITLE' => 'title', 'THREADS' => 'threads', 'UPDATED' => 'updated'));
		echo getResponseJSON("", "", [], json_encode(forumPage($arrResult, $arrContent_a, -1)));
	}
}

// a maintainer sets the boards: { boards: [{ code, title, about }] } (a board removed keeps its threads on disk, unlisted)
function forumOpBoardSave($arrContent_a)
{
	$arrBoards = array();
	$intI = 0;
	$arrBoard = null;
	$strCode = '';

	if (!isReadOnlyMaintainer())
	{
		echo getResponseJSON("", ERR_SPACEREADONLY, [], "");
	}
	else if (!isset($arrContent_a['boards']) || !is_array($arrContent_a['boards']))
	{
		echo getResponseJSON("", ERR_PARAMETERSMISSING, [], "");
	}
	else
	{
		for ($intI = 0; $intI < count($arrContent_a['boards']); $intI++)
		{
			$arrBoard = $arrContent_a['boards'][$intI];
			$strCode = isset($arrBoard['code']) ? preg_replace('/[^a-z0-9\-]/', '', strtolower((string)$arrBoard['code'])) : '';
			if ((strlen($strCode) > 0) && ($strCode !== FORUM_SYSTEMBOARD) && isset($arrBoard['title']))
			{
				$arrBoards[] = array('code' => $strCode, 'title' => forumClip((string)$arrBoard['title'], FORUM_TITLEMAX), 'about' => forumClip(isset($arrBoard['about']) ? (string)$arrBoard['about'] : '', 400));
			}
		}
		forumWriteJSON(forumDir('') . 'boards.json', $arrBoards);
		echo getResponseJSON("Boards saved.", "", [], json_encode(forumBoards()));
	}
}

// a contact added or removed: { user: <login name> }
function forumOpContact($arrContent_a, $blnAdd_a)
{
	global $g_strUserKey;
	$strUsername = isset($arrContent_a['user']) ? trim((string)$arrContent_a['user']) : '';
	$strUserFile = (strlen($strUsername) > 0) ? findUserFileByUsername($strUsername) : '';
	$arrUser = null;
	$arrContacts = forumContacts($g_strUserKey);
	$arrKept = array();
	$intI = 0;

	if (strlen($strUserFile) == 0)
	{
		echo getResponseJSON("", "No such member.", [], "");
	}
	else
	{
		$arrUser = getUserFile($strUserFile);
		for ($intI = 0; $intI < count($arrContacts); $intI++)
		{
			if ($arrContacts[$intI] !== $arrUser['userkey'])
			{
				$arrKept[] = $arrContacts[$intI];
			}
		}
		if ($blnAdd_a && ($arrUser['userkey'] !== $g_strUserKey))
		{
			$arrKept[] = $arrUser['userkey'];
		}
		forumWriteJSON(forumDir('contacts') . $g_strUserKey . '.json', $arrKept);
		echo getResponseJSON($blnAdd_a ? "Contact added." : "Contact removed.", "", [], json_encode(forumMembersByKeys($arrKept)));
	}
}

// this member's contacts, a page of them as a list asks for it: content { offset, limit, search, order } (forumPage);
// each marked contact: true, as the members list marks them
function forumOpContacts($arrContent_a)
{
	global $g_strUserKey;
	$arrResult = forumMembersByKeys(forumContacts($g_strUserKey));
	$intI = 0;

	for ($intI = 0; $intI < count($arrResult); $intI++)
	{
		$arrResult[$intI]['contact'] = true;
	}
	$arrResult = forumListOrder(forumListFilter($arrResult, $arrContent_a, array('alias', 'username', 'about')), $arrContent_a, array('ALIAS' => 'alias', 'USERNAME' => 'username', 'SINCE' => 'since', 'CONTACT' => 'contact'));

	echo getResponseJSON("", "", [], json_encode(forumPage($arrResult, $arrContent_a, -1)));
}

// one of the member's messages removed (their copy only): { guid }
function forumOpDeleteMessage($arrContent_a)
{
	global $g_strUserKey;
	$strGuid = isset($arrContent_a['guid']) ? forumSafeGuid($arrContent_a['guid']) : '';
	$strFile = forumDir('messages/' . $g_strUserKey) . $strGuid . '.json';

	if ((strlen($strGuid) == 0) || !file_exists($strFile))
	{
		echo getResponseJSON("", "No such message.", [], "");
	}
	else
	{
		unlink($strFile);
		echo getResponseJSON("Message removed.", "", [], "");
	}
}

// a post removed by its author or a maintainer: { post } (the first post of a thread goes with deletethread)
function forumOpDeletePost($arrContent_a)
{
	global $g_strUserKey;
	$strGuid = isset($arrContent_a['post']) ? forumSafeGuid($arrContent_a['post']) : '';
	$arrPost = forumPostByGuid($strGuid);
	$arrThread = null;

	if ($arrPost === null)
	{
		echo getResponseJSON("", "No such post.", [], "");
	}
	else if (($arrPost['author'] !== $g_strUserKey) && !isReadOnlyMaintainer())
	{
		echo getResponseJSON("", "That post is not yours.", [], "");
	}
	else if ($arrPost['number'] == 1)
	{
		echo getResponseJSON("", "The first post goes with its thread.", [], "");
	}
	else
	{
		$arrPost['deleted'] = true;
		$arrPost['text'] = '';
		$arrPost['attachments'] = array();
		forumWriteJSON(forumPostPath($arrPost['thread'], $arrPost['number']), $arrPost);
		$arrThread = forumThreadByGuid($arrPost['thread']);
		if ($arrThread !== null)
		{
			forumThreadRecount($arrThread);
		}
		echo getResponseJSON("Post removed.", "", [], "");
	}
}

// a thread removed by its author or a maintainer: { thread }
function forumOpDeleteThread($arrContent_a)
{
	global $g_strUserKey;
	$strGuid = isset($arrContent_a['thread']) ? forumSafeGuid($arrContent_a['thread']) : '';
	$arrThread = forumThreadByGuid($strGuid);
	$arrFiles = null;
	$intI = 0;

	if ($arrThread === null)
	{
		echo getResponseJSON("", "No such thread.", [], "");
	}
	else if (($arrThread['author'] !== $g_strUserKey) && !isReadOnlyMaintainer())
	{
		echo getResponseJSON("", "That thread is not yours.", [], "");
	}
	else
	{
		$arrFiles = glob(forumDir('posts/' . $strGuid) . '*.json');
		if (is_array($arrFiles))
		{
			for ($intI = 0; $intI < count($arrFiles); $intI++)
			{
				unlink($arrFiles[$intI]);
			}
		}
		@rmdir(forumDir('posts/' . $strGuid));
		unlink(forumDir('threads/' . $arrThread['board']) . $strGuid . '.json');
		echo getResponseJSON("Thread removed.", "", [], "");
	}
}

// a post edited by its author: { post, text, attachments: [guids] }
function forumOpEdit($arrContent_a)
{
	global $g_strUserKey;
	$strGuid = isset($arrContent_a['post']) ? forumSafeGuid($arrContent_a['post']) : '';
	$arrPost = forumPostByGuid($strGuid);
	$strText = isset($arrContent_a['text']) ? forumCleanText((string)$arrContent_a['text']) : '';
	$arrThread = null;

	if ($arrPost === null)
	{
		echo getResponseJSON("", "No such post.", [], "");
	}
	else if ($arrPost['author'] !== $g_strUserKey)
	{
		echo getResponseJSON("", "That post is not yours.", [], "");
	}
	else if (strlen(trim($strText)) == 0)
	{
		echo getResponseJSON("", "A post needs some text.", [], "");
	}
	else if (hasBlockedWords($strText))
	{
		echo getResponseJSON("", MSG_BLOCKEDWORDFOUND, [], "");
	}
	else
	{
		$arrThread = forumThreadByGuid($arrPost['thread']);
		if (($arrThread !== null) && $arrThread['locked'] && !isReadOnlyMaintainer())
		{
			echo getResponseJSON("", "That thread is locked.", [], "");
		}
		else
		{
			$arrPost['text'] = $strText;
			$arrPost['edited'] = forumNow();
			$arrPost['attachments'] = forumClaimAttachments(isset($arrContent_a['attachments']) ? $arrContent_a['attachments'] : array(), $arrPost['guid'], '');
			forumWriteJSON(forumPostPath($arrPost['thread'], $arrPost['number']), $arrPost);
			echo getResponseJSON("Post saved.", "", [], json_encode(forumPostPublic($arrPost)));
		}
	}
}

// an attachment's bytes (GET or POST): inline for pictures, a download for the rest. Members only; the shell's session
// or device cookie is the login, as for everything else
function forumOpFile($strGuid_a)
{
	$strGuid = forumSafeGuid($strGuid_a);
	$strMeta = forumDir('attachments') . $strGuid . '.json';
	$arrRecord = null;
	$arrTypes = array('jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp', 'txt' => 'text/plain', 'md' => 'text/plain', 'pdf' => 'application/pdf', 'zip' => 'application/zip', 'mp3' => 'audio/mpeg', 'json' => 'application/json', 'csv' => 'text/csv');
	$strType = 'application/octet-stream';
	$blnInline = false;

	if (!validLogin() || !validCurrentUser())
	{
		header('HTTP/1.1 403 Forbidden');
		echo 'Members only.';
	}
	else if ((strlen($strGuid) == 0) || !file_exists($strMeta) || !file_exists(forumDir('attachments') . $strGuid))
	{
		header('HTTP/1.1 404 Not Found');
		echo 'No such file.';
	}
	else
	{
		$arrRecord = json_decode(file_get_contents($strMeta), true);
		if (isset($arrTypes[$arrRecord['kind']]))
		{
			$strType = $arrTypes[$arrRecord['kind']];
		}
		$blnInline = (strpos($strType, 'image/') === 0) || ($strType == 'application/pdf') || ($strType == 'audio/mpeg');
		header('Content-Type: ' . $strType);
		header('Content-Length: ' . (string)filesize(forumDir('attachments') . $strGuid));
		header('Content-Disposition: ' . ($blnInline ? 'inline' : 'attachment') . '; filename="' . str_replace('"', '', $arrRecord['name']) . '"');
		header('X-Content-Type-Options: nosniff');
		header('Cache-Control: private, max-age=3600');
		readfile(forumDir('attachments') . $strGuid);
	}
	exit;
}

// the members, newest first, those matching the words given when some are (name, display name, about), as a list asks
// for them: content { offset, limit, search, order } (forumPage) - each with contact: true when this member has them
// among their contacts
function forumOpMembers($strWords_a, $arrContent_a)
{
	global $g_strUserKey;
	$arrMembers = forumMembersAll();
	$arrContacts = forumMembersByKeys(forumContacts($g_strUserKey));
	$arrNames = array();
	$arrResult = array();
	$strWords = strtolower(trim($strWords_a));
	$intI = 0;
	$blnKeeper = isReadOnlyMaintainer();
	$arrConnected = $blnKeeper ? forumMembersConnected() : array();
	$arrOrderKeys = array('ALIAS' => 'alias', 'USERNAME' => 'username', 'SINCE' => 'since', 'CONTACT' => 'contact');

	for ($intI = 0; $intI < count($arrContacts); $intI++)
	{
		$arrNames[$arrContacts[$intI]['username']] = true;
	}
	for ($intI = 0; $intI < count($arrMembers); $intI++)
	{
		if ((strlen($strWords) == 0) || (strpos(strtolower($arrMembers[$intI]['username'] . ' ' . $arrMembers[$intI]['alias'] . ' ' . $arrMembers[$intI]['about']), $strWords) !== false))
		{
			$arrMembers[$intI]['contact'] = isset($arrNames[$arrMembers[$intI]['username']]);
			if ($blnKeeper)
			{
				// keepers only: how each member last connected, and when
				$arrMembers[$intI]['connectedby'] = isset($arrConnected[$arrMembers[$intI]['username']]) ? $arrConnected[$arrMembers[$intI]['username']]['connectedby'] : '';
				$arrMembers[$intI]['lastconnected'] = isset($arrConnected[$arrMembers[$intI]['username']]) ? $arrConnected[$arrMembers[$intI]['username']]['lastconnected'] : '';
			}
			$arrResult[] = $arrMembers[$intI];
		}
	}
	if ($blnKeeper)
	{
		$arrOrderKeys['CONNECTEDBY'] = 'connectedby';
		$arrOrderKeys['LASTCONNECTED'] = 'lastconnected';
	}
	$arrResult = forumListOrder(forumListFilter($arrResult, $arrContent_a, array('alias', 'username', 'about')), $arrContent_a, $arrOrderKeys);

	echo getResponseJSON("", "", [], json_encode(forumPage($arrResult, $arrContent_a, -1)));
}

// one message of the member's, marked read
function forumOpMessage($strGuid_a)
{
	global $g_strUserKey;
	$strGuid = forumSafeGuid($strGuid_a);
	$strFile = forumDir('messages/' . $g_strUserKey) . $strGuid . '.json';
	$arrMessage = null;

	if ((strlen($strGuid) == 0) || !file_exists($strFile))
	{
		echo getResponseJSON("", "No such message.", [], "");
	}
	else
	{
		$arrMessage = json_decode(file_get_contents($strFile), true);
		if (!$arrMessage['read'])
		{
			$arrMessage['read'] = true;
			forumWriteJSON($strFile, $arrMessage);
		}
		echo getResponseJSON("", "", [], json_encode($arrMessage));
	}
}

// the member's messages: p3 = in | out (in when empty); newest first, texts left out (message fetches one); a page of
// them as a list asks for it: content { offset, limit, search, order } (forumPage), and how many are unread
function forumOpMessages($strFolder_a, $arrContent_a)
{
	global $g_strUserKey;
	$strFolder = ($strFolder_a == 'out') ? 'out' : 'in';
	$strWho = ($strFolder == 'in') ? 'fromname' : 'toname';
	$arrAll = forumMessagesOf($g_strUserKey, $strFolder);
	$arrPage = null;
	$intI = 0;
	$intUnread = 0;

	for ($intI = 0; $intI < count($arrAll); $intI++)
	{
		if (($strFolder == 'in') && !$arrAll[$intI]['read'])
		{
			$intUnread++;
		}
	}
	$arrPage = forumPage(forumListOrder(forumListFilter($arrAll, $arrContent_a, array('subject', $strWho)), $arrContent_a, array('READ' => 'read', 'SUBJECT' => 'subject', 'WHO' => $strWho, 'WHEN' => 'created', 'FILES' => 'attachments')), $arrContent_a, -1);
	for ($intI = 0; $intI < count($arrPage['items']); $intI++)
	{
		unset($arrPage['items'][$intI]['text']);
	}
	$arrPage['unread'] = $intUnread;
	$arrPage['folder'] = $strFolder;

	echo getResponseJSON("", "", [], json_encode($arrPage));
}

// a new thread with its first post: { board, title, text, attachments: [guids] }
function forumOpNewThread($arrContent_a)
{
	global $g_strUserKey;
	$arrUser = getCurrentUserFile();
	$strBoard = isset($arrContent_a['board']) ? preg_replace('/[^a-z0-9\-]/', '', strtolower((string)$arrContent_a['board'])) : '';
	$strTitle = isset($arrContent_a['title']) ? forumClip(trim(strip_tags((string)$arrContent_a['title'])), FORUM_TITLEMAX) : '';
	$strText = isset($arrContent_a['text']) ? forumCleanText((string)$arrContent_a['text']) : '';
	$arrThread = null;
	$arrPost = null;
	$strNow = forumNow();

	if (forumBoard($strBoard) === null)
	{
		echo getResponseJSON("", "No such board.", [], "");
	}
	else if (($strBoard === FORUM_SYSTEMBOARD) && !isReadOnlyMaintainer())
	{
		echo getResponseJSON("", "Only the keepers start threads on the System board.", [], "");
	}
	else if ((strlen($strTitle) == 0) || (strlen(trim($strText)) == 0))
	{
		echo getResponseJSON("", "A thread needs a title and some text.", [], "");
	}
	else if (hasBlockedWords($strTitle) || hasBlockedWords($strText))
	{
		echo getResponseJSON("", MSG_BLOCKEDWORDFOUND, [], "");
	}
	else
	{
		$arrThread = array('guid' => forumGuid(), 'board' => $strBoard, 'title' => $strTitle, 'author' => $g_strUserKey, 'authorname' => $arrUser['alias'], 'created' => $strNow, 'updated' => $strNow, 'posts' => 1, 'lastby' => $arrUser['alias'], 'locked' => false, 'pinned' => false);
		$arrPost = array('guid' => forumGuid(), 'thread' => $arrThread['guid'], 'number' => 1, 'author' => $g_strUserKey, 'authorname' => $arrUser['alias'], 'created' => $strNow, 'edited' => '', 'text' => $strText, 'attachments' => array(), 'deleted' => false);
		$arrPost['attachments'] = forumClaimAttachments(isset($arrContent_a['attachments']) ? $arrContent_a['attachments'] : array(), $arrPost['guid'], '');
		forumEnsureDir(forumDir('threads/' . $strBoard));
		forumEnsureDir(forumDir('posts/' . $arrThread['guid']));
		forumWriteJSON(forumPostPath($arrThread['guid'], 1), $arrPost);
		forumWriteJSON(forumDir('threads/' . $strBoard) . $arrThread['guid'] . '.json', $arrThread);
		echo getResponseJSON("Thread started.", "", [], json_encode(forumThreadPublic($arrThread)));
	}
}

// one post of a thread, whole (its text and attachments), for its own window, a quote or an edit: p3 = the thread's
// guid, content { post: guid }
function forumOpPost($strThread_a, $arrContent_a)
{
	$strThread = forumSafeGuid($strThread_a);
	$strPost = isset($arrContent_a['post']) ? forumSafeGuid($arrContent_a['post']) : '';
	$arrPosts = ((strlen($strThread) > 0) && (strlen($strPost) > 0)) ? forumPostsOf($strThread) : array();
	$arrFound = null;
	$intI = 0;

	for ($intI = 0; $intI < count($arrPosts); $intI++)
	{
		if ($arrPosts[$intI]['guid'] === $strPost)
		{
			$arrFound = $arrPosts[$intI];
		}
	}
	if ($arrFound === null)
	{
		echo getResponseJSON("", "No such post.", [], "");
	}
	else
	{
		echo getResponseJSON("", "", [], json_encode(forumPostPublic($arrFound)));
	}
}

// a member's public profile by login name (the member's own when empty): what the shell holds, plus their forum counts
function forumOpProfile($strUsername_a)
{
	global $g_strUserKey;
	$strUserFile = (strlen($strUsername_a) > 0) ? findUserFileByUsername($strUsername_a) : ($g_strUserKey . '.json');
	$arrUser = null;
	$arrResult = null;

	if ((strlen($strUserFile) == 0) || !file_exists(forumUsersDir() . basename($strUserFile)))
	{
		echo getResponseJSON("", "No such member.", [], "");
	}
	else
	{
		$arrUser = getUserFile($strUserFile);
		$arrResult = forumMemberPublic($arrUser);
		$arrResult['posts'] = forumPostCountOf($arrUser['userkey']);
		$arrResult['contact'] = in_array($arrUser['userkey'], forumContacts($g_strUserKey));
		$arrResult['me'] = ($arrUser['userkey'] === $g_strUserKey);
		echo getResponseJSON("", "", [], json_encode($arrResult));
	}
}

// a reply: { thread, text, attachments: [guids] }
function forumOpReply($arrContent_a)
{
	global $g_strUserKey;
	$arrUser = getCurrentUserFile();
	$strGuid = isset($arrContent_a['thread']) ? forumSafeGuid($arrContent_a['thread']) : '';
	$arrThread = forumThreadByGuid($strGuid);
	$strText = isset($arrContent_a['text']) ? forumCleanText((string)$arrContent_a['text']) : '';
	$arrPost = null;
	$intNumber = 0;
	$strNow = forumNow();

	if ($arrThread === null)
	{
		echo getResponseJSON("", "No such thread.", [], "");
	}
	else if ($arrThread['locked'] && !isReadOnlyMaintainer())
	{
		echo getResponseJSON("", "That thread is locked.", [], "");
	}
	else if (strlen(trim($strText)) == 0)
	{
		echo getResponseJSON("", "A reply needs some text.", [], "");
	}
	else if (hasBlockedWords($strText))
	{
		echo getResponseJSON("", MSG_BLOCKEDWORDFOUND, [], "");
	}
	else
	{
		$intNumber = forumPostNextNumber($strGuid);
		$arrPost = array('guid' => forumGuid(), 'thread' => $strGuid, 'number' => $intNumber, 'author' => $g_strUserKey, 'authorname' => $arrUser['alias'], 'created' => $strNow, 'edited' => '', 'text' => $strText, 'attachments' => array(), 'deleted' => false);
		$arrPost['attachments'] = forumClaimAttachments(isset($arrContent_a['attachments']) ? $arrContent_a['attachments'] : array(), $arrPost['guid'], '');
		forumWriteJSON(forumPostPath($strGuid, $intNumber), $arrPost);
		$arrThread['updated'] = $strNow;
		$arrThread['lastby'] = $arrUser['alias'];
		forumThreadRecount($arrThread);
		echo getResponseJSON("Reply posted.", "", [], json_encode(forumPostPublic($arrPost)));
	}
}

// a post or a message reported to the maintainers: { post | message, reason }
function forumOpReport($arrContent_a)
{
	global $g_strUserKey;
	$arrUser = getCurrentUserFile();
	$strPost = isset($arrContent_a['post']) ? forumSafeGuid($arrContent_a['post']) : '';
	$strMessage = isset($arrContent_a['message']) ? forumSafeGuid($arrContent_a['message']) : '';
	$strReason = isset($arrContent_a['reason']) ? forumClip(trim(strip_tags((string)$arrContent_a['reason'])), 1000) : '';
	$arrReport = null;

	if ((strlen($strPost) == 0) && (strlen($strMessage) == 0))
	{
		echo getResponseJSON("", ERR_PARAMETERSMISSING, [], "");
	}
	else
	{
		$arrReport = array('guid' => forumGuid(), 'by' => $g_strUserKey, 'byname' => $arrUser['alias'], 'post' => $strPost, 'message' => $strMessage, 'reason' => $strReason, 'created' => forumNow());
		forumWriteJSON(forumDir('reports') . $arrReport['guid'] . '.json', $arrReport);
		echo getResponseJSON("Reported. Thank you - the keepers will look.", "", [], "");
	}
}

// the reports, for the maintainers
function forumOpReports()
{
	$arrFiles = null;
	$arrResult = array();
	$intI = 0;

	if (!isReadOnlyMaintainer())
	{
		echo getResponseJSON("", ERR_SPACEREADONLY, [], "");
	}
	else
	{
		$arrFiles = glob(forumDir('reports') . '*.json');
		if (is_array($arrFiles))
		{
			for ($intI = 0; $intI < count($arrFiles); $intI++)
			{
				$arrResult[] = json_decode(file_get_contents($arrFiles[$intI]), true);
			}
		}
		echo getResponseJSON("", "", [], json_encode($arrResult));
	}
}

// threads and posts holding the words given (plain text match, newest first), a page of them as a list asks for it:
// content { words, offset, limit, search, order } (forumPage)
function forumOpSearch($strWords_a, $arrContent_a)
{
	$strWords = strtolower(trim($strWords_a));
	$arrBoards = forumBoards();
	$arrResult = array();
	$arrThreads = null;
	$arrPosts = null;
	$intB = 0;
	$intT = 0;
	$intP = 0;

	if (strlen($strWords) < 2)
	{
		echo getResponseJSON("", "A word or two to look for, please.", [], "");
	}
	else
	{
		for ($intB = 0; $intB < count($arrBoards); $intB++)
		{
			$arrThreads = forumThreadsOf($arrBoards[$intB]['code']);
			for ($intT = 0; $intT < count($arrThreads); $intT++)
			{
				$arrPosts = forumPostsOf($arrThreads[$intT]['guid']);
				for ($intP = 0; $intP < count($arrPosts); $intP++)
				{
					if (!$arrPosts[$intP]['deleted'] && ((strpos(strtolower($arrPosts[$intP]['text']), $strWords) !== false) || (($intP == 0) && (strpos(strtolower($arrThreads[$intT]['title']), $strWords) !== false))))
					{
						$arrResult[] = array('thread' => $arrThreads[$intT]['guid'], 'title' => $arrThreads[$intT]['title'], 'board' => $arrBoards[$intB]['code'], 'post' => $arrPosts[$intP]['guid'], 'number' => $arrPosts[$intP]['number'], 'authorname' => $arrPosts[$intP]['authorname'], 'created' => $arrPosts[$intP]['created'], 'snippet' => forumSnippet($arrPosts[$intP]['text'], $strWords));
					}
				}
			}
		}
		usort($arrResult, 'forumByCreatedDesc');
		$arrResult = forumListOrder(forumListFilter($arrResult, $arrContent_a, array('title', 'authorname', 'snippet')), $arrContent_a, array('TITLE' => 'title', 'NUMBER' => 'number', 'AUTHOR' => 'authorname', 'CREATED' => 'created'));
		echo getResponseJSON("", "", [], json_encode(forumPage($arrResult, $arrContent_a, -1)));
	}
}

// a message to a member: { to (login name), subject, text, attachments: [guids] } - a copy each side
function forumOpSend($arrContent_a)
{
	global $g_strUserKey;
	$arrUser = getCurrentUserFile();
	$strTo = isset($arrContent_a['to']) ? trim((string)$arrContent_a['to']) : '';
	$strToFile = (strlen($strTo) > 0) ? findUserFileByUsername($strTo) : '';
	$arrTo = null;
	$strSubject = isset($arrContent_a['subject']) ? forumClip(trim(strip_tags((string)$arrContent_a['subject'])), FORUM_SUBJECTMAX) : '';
	$strText = isset($arrContent_a['text']) ? forumCleanText((string)$arrContent_a['text']) : '';
	$arrMessage = null;
	// a secured message: the page has encoded the subject and the text under two pictures only the two members hold.
	// What arrives is an address list (base64); this side cannot read it, so it has no subject to keep, no words to
	// check and no attachments to hang on it
	$blnSecured = isset($arrContent_a['secured']) && ($arrContent_a['secured'] === true);
	$blnSecuredOk = true;

	if ($blnSecured)
	{
		$strText = isset($arrContent_a['text']) ? (string)$arrContent_a['text'] : '';
		$strSubject = 'Secured message';
		$blnSecuredOk = (strlen($strText) > 0) && (strlen($strText) <= FORUM_SECUREDMAX) && (preg_match('/^[A-Za-z0-9+\/]+=*$/', $strText) === 1);
	}

	if (strlen($strToFile) == 0)
	{
		echo getResponseJSON("", "No such member.", [], "");
	}
	else if (!$blnSecuredOk)
	{
		echo getResponseJSON("", "That secured message is too long or not as expected.", [], "");
	}
	else if (strlen(trim($strText)) == 0)
	{
		echo getResponseJSON("", "A message needs some text.", [], "");
	}
	else if (!$blnSecured && (hasBlockedWords($strSubject) || hasBlockedWords($strText)))
	{
		echo getResponseJSON("", MSG_BLOCKEDWORDFOUND, [], "");
	}
	else
	{
		$arrTo = getUserFile($strToFile);
		$arrMessage = array('guid' => forumGuid(), 'from' => $g_strUserKey, 'fromname' => $arrUser['alias'], 'fromuser' => $arrUser['username'], 'to' => $arrTo['userkey'], 'toname' => $arrTo['alias'], 'touser' => $arrTo['username'], 'subject' => (strlen($strSubject) > 0) ? $strSubject : '(no subject)', 'text' => $strText, 'created' => forumNow(), 'read' => false, 'folder' => 'in', 'attachments' => array(), 'secured' => $blnSecured);
		$arrMessage['attachments'] = $blnSecured ? array() : forumClaimAttachments(isset($arrContent_a['attachments']) ? $arrContent_a['attachments'] : array(), '', $arrMessage['guid']);
		forumEnsureDir(forumDir('messages/' . $arrTo['userkey']));
		forumEnsureDir(forumDir('messages/' . $g_strUserKey));
		forumWriteJSON(forumDir('messages/' . $arrTo['userkey']) . $arrMessage['guid'] . '.json', $arrMessage);
		$arrMessage['folder'] = 'out';
		$arrMessage['read'] = true;
		forumWriteJSON(forumDir('messages/' . $g_strUserKey) . $arrMessage['guid'] . '.json', $arrMessage);
		echo getResponseJSON("Message sent.", "", [], json_encode($arrMessage));
	}
}

// what the page needs to start: the limits, who this is, whether they keep the site, the unread count
function forumOpSettings()
{
	global $g_strUserKey;
	$arrSettings = forumSettings();
	$arrUser = getCurrentUserFile();
	$arrIn = forumMessagesOf($g_strUserKey, 'in');
	$intUnread = 0;
	$intI = 0;

	for ($intI = 0; $intI < count($arrIn); $intI++)
	{
		if (!$arrIn[$intI]['read'])
		{
			$intUnread++;
		}
	}

	echo getResponseJSON("", "", [], json_encode(array(
		'attachmentmax' => (int)$arrSettings['attachmentmax'],
		'attachmentkinds' => $arrSettings['attachmentkinds'],
		'pagesize' => (int)$arrSettings['pagesize'],
		'me' => forumMemberPublic($arrUser),
		'keeper' => isReadOnlyMaintainer(),
		'unread' => $intUnread
	)));
}

// a thread with a page of its posts as its list shows them - each post's start as plain words (excerpt), not its text
// (post fetches one post whole): p3 = guid, content { offset, limit, search, pick } (forumPage); search looks through
// the posts' texts and authors; pick ('first', 'last' or a post's guid) asks for the page that post is on in place of
// the offset, and is answered as pick; fallback ('first' or 'last') is picked when that post is not there (removed,
// or not among what the search holds); pick is null when there is no post to pick
function forumOpThread($strGuid_a, $arrContent_a)
{
	$strGuid = forumSafeGuid($strGuid_a);
	$arrThread = forumThreadByGuid($strGuid);
	$strPick = isset($arrContent_a['pick']) ? (string)$arrContent_a['pick'] : '';
	$strFallback = isset($arrContent_a['fallback']) ? (string)$arrContent_a['fallback'] : '';
	$arrPosts = null;
	$arrPage = null;
	$intPick = -1;
	$intI = 0;

	if ($arrThread === null)
	{
		echo getResponseJSON("", "No such thread.", [], "");
	}
	else
	{
		$arrPosts = forumListFilter(forumPostsOf($strGuid), $arrContent_a, array('text', 'authorname'));
		if (($strPick === 'first') && (count($arrPosts) > 0))
		{
			$intPick = 0;
		}
		else if (($strPick === 'last') && (count($arrPosts) > 0))
		{
			$intPick = count($arrPosts) - 1;
		}
		else if (strlen($strPick) > 0)
		{
			for ($intI = 0; $intI < count($arrPosts); $intI++)
			{
				if ($arrPosts[$intI]['guid'] === $strPick)
				{
					$intPick = $intI;
				}
			}
		}
		if (($intPick < 0) && (strlen($strPick) > 0) && (count($arrPosts) > 0) && (($strFallback === 'first') || ($strFallback === 'last')))
		{
			$intPick = ($strFallback === 'first') ? 0 : (count($arrPosts) - 1);
		}
		$arrPage = forumPage($arrPosts, $arrContent_a, $intPick);
		for ($intI = 0; $intI < count($arrPage['items']); $intI++)
		{
			$arrPage['items'][$intI] = forumPostSummary($arrPage['items'][$intI]);
		}
		$arrPage['pick'] = ($intPick >= 0) ? forumPostSummary($arrPosts[$intPick]) : null;
		$arrPage['thread'] = forumThreadPublic($arrThread);
		echo getResponseJSON("", "", [], json_encode($arrPage));
	}
}

// a thread's flag set or cleared by a maintainer: { thread, on }
function forumOpThreadFlag($arrContent_a, $strFlag_a)
{
	$strGuid = isset($arrContent_a['thread']) ? forumSafeGuid($arrContent_a['thread']) : '';
	$arrThread = forumThreadByGuid($strGuid);

	if (!isReadOnlyMaintainer())
	{
		echo getResponseJSON("", ERR_SPACEREADONLY, [], "");
	}
	else if ($arrThread === null)
	{
		echo getResponseJSON("", "No such thread.", [], "");
	}
	else
	{
		$arrThread[$strFlag_a] = (isset($arrContent_a['on']) && $arrContent_a['on']) ? true : false;
		forumWriteJSON(forumDir('threads/' . $arrThread['board']) . $strGuid . '.json', $arrThread);
		echo getResponseJSON("Thread " . ($arrThread[$strFlag_a] ? $strFlag_a : "un" . $strFlag_a) . ".", "", [], json_encode(forumThreadPublic($arrThread)));
	}
}

// a board's threads, pinned first then newest activity first: p3 = board; a page of them as a list asks for it:
// content { offset, limit, search, order } (forumPage)
function forumOpThreads($strBoard_a, $arrContent_a)
{
	$strBoard = preg_replace('/[^a-z0-9\-]/', '', strtolower($strBoard_a));
	$arrBoard = forumBoard($strBoard);
	$arrThreads = null;
	$arrPage = null;
	$intI = 0;

	if ($arrBoard === null)
	{
		echo getResponseJSON("", "No such board.", [], "");
	}
	else
	{
		$arrThreads = forumThreadsOf($strBoard);
		usort($arrThreads, 'forumByPinnedThenUpdated');
		$arrPage = forumPage(forumListOrder(forumListFilter($arrThreads, $arrContent_a, array('title', 'lastby')), $arrContent_a, array('TITLE' => 'title', 'POSTS' => 'posts', 'LASTBY' => 'lastby', 'UPDATED' => 'updated')), $arrContent_a, -1);
		for ($intI = 0; $intI < count($arrPage['items']); $intI++)
		{
			$arrPage['items'][$intI] = forumThreadPublic($arrPage['items'][$intI]);
		}
		$arrPage['board'] = $arrBoard;
		echo getResponseJSON("", "", [], json_encode($arrPage));
	}
}

// ---------------------------------------------------------------------------------------------------------------------
// helpers (alphabetical)
// ---------------------------------------------------------------------------------------------------------------------

function forumAttachmentPublic($arrRecord_a)
{
	return array('guid' => $arrRecord_a['guid'], 'name' => $arrRecord_a['name'], 'size' => $arrRecord_a['size'], 'kind' => $arrRecord_a['kind']);
}

function forumBoard($strCode_a)
{
	$arrBoards = forumBoards();
	$arrResult = null;
	$intI = 0;

	for ($intI = 0; $intI < count($arrBoards); $intI++)
	{
		if ($arrBoards[$intI]['code'] === $strCode_a)
		{
			$arrResult = $arrBoards[$intI];
		}
	}

	return $arrResult;
}

// the boards; a site without any gets one to start with

function forumBoards()
{
	$strFile = forumDir('') . 'boards.json';
	$arrResult = null;

	if (file_exists($strFile))
	{
		$arrResult = json_decode(file_get_contents($strFile), true);
	}
	if (!is_array($arrResult) || (count($arrResult) == 0))
	{
		$arrResult = array(array('code' => 'general', 'title' => 'General', 'about' => 'Anything at all. Be nice, be lawful.'));
		forumWriteJSON($strFile, $arrResult);
	}
	$arrResult[] = array('code' => FORUM_SYSTEMBOARD, 'title' => 'System', 'about' => 'About, privacy, terms and etiquette in every language, and what this forum is. Read only.');

	return $arrResult;
}

function forumByCreatedDesc($arrA_a, $arrB_a)
{
	return strcmp($arrB_a['created'], $arrA_a['created']);
}

function forumByPinnedThenUpdated($arrA_a, $arrB_a)
{
	$intResult = ((int)$arrB_a['pinned']) - ((int)$arrA_a['pinned']);
	if ($intResult == 0)
	{
		$intResult = strcmp($arrB_a['updated'], $arrA_a['updated']);
	}
	return $intResult;
}

// the attachments a post or message takes: those of the guids given that this member uploaded and nothing else has
// claimed (or that this very post holds already); their records are marked with their owner post / message

function forumBySinceDesc($arrA_a, $arrB_a)
{
	return strcmp($arrB_a['since'], $arrA_a['since']);
}

function forumClaimAttachments($arrGuids_a, $strPost_a, $strMessage_a)
{
	global $g_strUserKey;
	$arrResult = array();
	$intI = 0;
	$strGuid = '';
	$strMeta = '';
	$arrRecord = null;

	if (is_array($arrGuids_a))
	{
		for ($intI = 0; $intI < count($arrGuids_a); $intI++)
		{
			$strGuid = forumSafeGuid($arrGuids_a[$intI]);
			$strMeta = forumDir('attachments') . $strGuid . '.json';
			if ((strlen($strGuid) > 0) && file_exists($strMeta))
			{
				$arrRecord = json_decode(file_get_contents($strMeta), true);
				if (($arrRecord['owner'] === $g_strUserKey) && ((($arrRecord['post'] === '') && ($arrRecord['message'] === '')) || ($arrRecord['post'] === $strPost_a)))
				{
					$arrRecord['post'] = $strPost_a;
					$arrRecord['message'] = $strMessage_a;
					forumWriteJSON($strMeta, $arrRecord);
					$arrResult[] = forumAttachmentPublic($arrRecord);
				}
			}
		}
	}

	return $arrResult;
}

// wiki text as stored: HTML neutered (angle brackets escaped) but for the wiki's own <code> blocks, length clipped

function forumCleanText($strText_a)
{
	$strResult = str_replace("\r", "", $strText_a);
	$strResult = str_replace('<', '&lt;', $strResult);
	$strResult = str_replace('>', '&gt;', $strResult);
	$strResult = preg_replace('/&lt;(\/?)code&gt;/i', '<$1code>', $strResult);
	return forumClip($strResult, FORUM_TEXTMAX);
}

function forumClip($strText_a, $intMax_a)
{
	$strResult = $strText_a;
	if (strlen($strResult) > $intMax_a)
	{
		$strResult = substr($strResult, 0, $intMax_a);
	}
	return $strResult;
}

function forumContacts($strUserKey_a)
{
	$strFile = forumDir('contacts') . $strUserKey_a . '.json';
	$arrResult = null;

	if (file_exists($strFile))
	{
		$arrResult = json_decode(file_get_contents($strFile), true);
	}
	if (!is_array($arrResult))
	{
		$arrResult = array();
	}

	return $arrResult;
}

// a folder under system/forum/, with its trailing slash

function forumDir($strSub_a)
{
	global $g_strServerSystemDir;
	return $g_strServerSystemDir . 'forum/' . ((strlen($strSub_a) > 0) ? ($strSub_a . '/') : '');
}

function forumEnsureDir($strDir_a)
{
	if (!is_dir($strDir_a))
	{
		mkdir($strDir_a, 0775, true);
	}
}

function forumEnsureDirs()
{
	forumEnsureDir(forumDir(''));
	forumEnsureDir(forumDir('threads'));
	forumEnsureDir(forumDir('posts'));
	forumEnsureDir(forumDir('attachments'));
	forumEnsureDir(forumDir('messages'));
	forumEnsureDir(forumDir('contacts'));
	forumEnsureDir(forumDir('reports'));
}

// the System board's two threads written from their files, and written again when the files have changed (the
// thread keeps a stamp of what it was written from). The posts are made again only when the files' names or what they
// say have changed (the threads keep that stamp too, forumSystemFilesStamp). The repo ships both threads written, so
// a fresh copy writes nothing here. Answers the boards
function forumEnsureSystem()
{
	$strFiles = forumSystemFilesStamp();
	$arrThreads = forumSystemThreadsUnchanged($strFiles) ? array() : forumSystemThreads();
	$arrThread = null;
	$arrExisting = null;
	$arrPost = null;
	$arrOld = null;
	$arrFiles = null;
	$strDir = '';
	$strFile = '';
	$strStamp = '';
	$strNow = forumNow();
	$intI = 0;
	$intJ = 0;

	for ($intI = 0; $intI < count($arrThreads); $intI++)
	{
		$arrThread = $arrThreads[$intI];
		$strStamp = md5(json_encode($arrThread['posts']));
		$strFile = forumDir('threads/' . FORUM_SYSTEMBOARD) . $arrThread['guid'] . '.json';
		$arrExisting = file_exists($strFile) ? json_decode(file_get_contents($strFile), true) : null;
		if ((count($arrThread['posts']) > 0) && is_array($arrExisting) && isset($arrExisting['source']) && ($arrExisting['source'] === $strStamp))
		{
			// the files were touched but say the same: only the stamp of the files kept
			$arrExisting['files'] = $strFiles;
			forumWriteJSON($strFile, $arrExisting);
		}
		else if (count($arrThread['posts']) > 0)
		{
			$strDir = forumDir('posts/' . $arrThread['guid']);
			forumEnsureDir(forumDir('threads/' . FORUM_SYSTEMBOARD));
			forumEnsureDir($strDir);
			for ($intJ = 0; $intJ < count($arrThread['posts']); $intJ++)
			{
				$arrOld = file_exists(forumPostPath($arrThread['guid'], $intJ + 1)) ? json_decode(file_get_contents(forumPostPath($arrThread['guid'], $intJ + 1)), true) : null;
				$arrPost = array('guid' => (is_array($arrOld) && isset($arrOld['guid'])) ? $arrOld['guid'] : forumGuid(), 'thread' => $arrThread['guid'], 'number' => $intJ + 1, 'author' => '', 'authorname' => 'System', 'created' => (is_array($arrOld) && isset($arrOld['created'])) ? $arrOld['created'] : $strNow, 'edited' => '', 'text' => $arrThread['posts'][$intJ], 'attachments' => array(), 'deleted' => false);
				forumWriteJSON(forumPostPath($arrThread['guid'], $intJ + 1), $arrPost);
			}
			// posts past the end (a language or a page taken away) go
			$arrFiles = glob($strDir . '*.json');
			if (is_array($arrFiles))
			{
				for ($intJ = 0; $intJ < count($arrFiles); $intJ++)
				{
					if (intval(basename($arrFiles[$intJ], '.json')) > count($arrThread['posts']))
					{
						unlink($arrFiles[$intJ]);
					}
				}
			}
			forumWriteJSON($strFile, array('guid' => $arrThread['guid'], 'board' => FORUM_SYSTEMBOARD, 'title' => $arrThread['title'], 'author' => '', 'authorname' => 'System', 'created' => (is_array($arrExisting) && isset($arrExisting['created'])) ? $arrExisting['created'] : $strNow, 'updated' => $strNow, 'posts' => count($arrThread['posts']), 'lastby' => 'System', 'locked' => true, 'pinned' => true, 'source' => $strStamp, 'files' => $strFiles));
		}
	}

	return forumBoards();
}

// the start of a post as plain words, for its row in the thread's list: the wiki's marks taken out, up to a change of
// direction (a line  - - rtl - - : what follows reads right only drawn that way), at most FORUM_EXCERPTMAX characters
function forumExcerpt($arrPost_a)
{
	$strResult = '(removed)';
	$arrParts = null;
	$arrMatch = null;
	$strSpaced = '';

	if (empty($arrPost_a['deleted']))
	{
		$arrParts = preg_split('/^[ \t]*- - (?:rtl|ltr) - -[ \t]*$/m', (string)$arrPost_a['text']);
		$strResult = preg_replace('/\[\[Image:[^\]]*\]\]/i', ' ', $arrParts[0]);
		$strResult = preg_replace('/<\/?code>/i', ' ', $strResult);
		$strResult = preg_replace('/\[[^\]|]*\|([^\]]*)\]/', '$1', $strResult);
		$strResult = preg_replace("/'{2,}|=+/", ' ', $strResult);
		$strResult = preg_replace('/^[*#]+ ?/m', '', $strResult);
		// (text that is not UTF-8 is spaced byte by byte)
		$strSpaced = preg_replace('/\s+/u', ' ', $strResult);
		$strResult = trim(($strSpaced === null) ? preg_replace('/\s+/', ' ', $strResult) : $strSpaced);
		// (the text is kept with its angle brackets neutered; the list encodes what it shows itself)
		$strResult = str_replace(array('&lt;', '&gt;', '&amp;'), array('<', '>', '&'), $strResult);
		if (preg_match('/^.{' . FORUM_EXCERPTMAX . '}/su', $strResult, $arrMatch) && (strlen($arrMatch[0]) < strlen($strResult)))
		{
			$strResult = $arrMatch[0] . '...';
		}
	}

	return $strResult;
}

function forumGuid()
{
	return md5(uniqid('', true) . mt_rand());
}

// what everyone may know of a member: login name, display name, about, member since - never the email or the keys

function forumIsKeeperName($strUsername_a)
{
	$arrMaintainers = defined('READONLY_MAINTAINERS') ? array_map('trim', explode(',', strtolower(READONLY_MAINTAINERS))) : array();
	return in_array(strtolower($strUsername_a), $arrMaintainers);
}

// the items of a list holding the words a list's search box asks for (content { search }) in any of the keys given;
// all of them when it asks for none
function forumListFilter($arrItems_a, $arrContent_a, $arrKeys_a)
{
	$strSearch = isset($arrContent_a['search']) ? strtolower(trim((string)$arrContent_a['search'])) : '';
	$arrResult = array();
	$blnMatch = false;
	$intI = 0;
	$intK = 0;

	for ($intI = 0; $intI < count($arrItems_a); $intI++)
	{
		$blnMatch = (strlen($strSearch) == 0);
		for ($intK = 0; ($intK < count($arrKeys_a)) && !$blnMatch; $intK++)
		{
			if (isset($arrItems_a[$intI][$arrKeys_a[$intK]]) && !is_array($arrItems_a[$intI][$arrKeys_a[$intK]]) && (strpos(strtolower((string)$arrItems_a[$intI][$arrKeys_a[$intK]]), $strSearch) !== false))
			{
				$blnMatch = true;
			}
		}
		if ($blnMatch)
		{
			$arrResult[] = $arrItems_a[$intI];
		}
	}

	return $arrResult;
}

// the items of a list in the order a list asks for (content { order: [{ fieldname, ascending }] }, the second column
// deciding ties on the first, and so on); arrKeys_a: the list's column code -> the item's key. As they were when it
// asks for no column it knows. A list is counted, true and false are 1 and 0, anything else compared as words
function forumListOrder($arrItems_a, $arrContent_a, $arrKeys_a)
{
	$arrOrder = (isset($arrContent_a['order']) && is_array($arrContent_a['order'])) ? $arrContent_a['order'] : array();
	$arrColumns = array();
	$arrResult = $arrItems_a;
	$intI = 0;

	for ($intI = 0; $intI < count($arrOrder); $intI++)
	{
		if (is_array($arrOrder[$intI]) && isset($arrOrder[$intI]['fieldname']) && isset($arrKeys_a[(string)$arrOrder[$intI]['fieldname']]))
		{
			$arrColumns[] = array('key' => $arrKeys_a[(string)$arrOrder[$intI]['fieldname']], 'ascending' => !(isset($arrOrder[$intI]['ascending']) && ($arrOrder[$intI]['ascending'] === false)));
		}
	}
	if (count($arrColumns) > 0)
	{
		usort($arrResult, function($arrA_a, $arrB_a) use ($arrColumns)
		{
			$intResult = 0;
			$intC = 0;
			$varA = null;
			$varB = null;

			for ($intC = 0; ($intResult == 0) && ($intC < count($arrColumns)); $intC++)
			{
				$varA = forumListValue($arrA_a, $arrColumns[$intC]['key']);
				$varB = forumListValue($arrB_a, $arrColumns[$intC]['key']);
				if (is_int($varA) && is_int($varB))
				{
					$intResult = ($varA < $varB) ? -1 : (($varA > $varB) ? 1 : 0);
				}
				else
				{
					$intResult = strcmp(strtolower((string)$varA), strtolower((string)$varB));
					$intResult = ($intResult < 0) ? -1 : (($intResult > 0) ? 1 : 0);
				}
				if (!$arrColumns[$intC]['ascending'])
				{
					$intResult = -$intResult;
				}
			}

			return $intResult;
		});
	}

	return $arrResult;
}

// an item's value to put a list in order by: a list counted, true and false as 1 and 0, nothing as ''
function forumListValue($arrItem_a, $strKey_a)
{
	$varResult = isset($arrItem_a[$strKey_a]) ? $arrItem_a[$strKey_a] : '';

	if (is_array($varResult))
	{
		$varResult = count($varResult);
	}
	else if (is_bool($varResult))
	{
		$varResult = $varResult ? 1 : 0;
	}

	return $varResult;
}

// every active member, newest first

function forumMemberPublic($arrUser_a)
{
	return array('username' => $arrUser_a['username'], 'alias' => $arrUser_a['alias'], 'about' => isset($arrUser_a['about']) ? $arrUser_a['about'] : '', 'since' => isset($arrUser_a['datetime']) ? $arrUser_a['datetime'] : '', 'keeper' => forumIsKeeperName($arrUser_a['username']));
}

function forumMembersAll()
{
	$arrFiles = @scandir(forumUsersDir());
	$arrResult = array();
	$intI = 0;
	$arrUser = null;

	if (is_array($arrFiles))
	{
		for ($intI = 0; $intI < count($arrFiles); $intI++)
		{
			if (substr($arrFiles[$intI], -5) == '.json')
			{
				$arrUser = json_decode(file_get_contents(forumUsersDir() . $arrFiles[$intI]), true);
				if (is_array($arrUser) && isset($arrUser['username']) && !empty($arrUser['isactive']) && empty($arrUser['issysadmin']) && empty($arrUser['isproject']) && ($arrUser['username'] !== PUBLIC_USERKEY) && ($arrUser['username'] !== DEMO_USERKEY))
				{
					$arrResult[] = forumMemberPublic($arrUser);
				}
			}
		}
	}
	usort($arrResult, 'forumBySinceDesc');

	return $arrResult;
}

function forumMembersByKeys($arrKeys_a)
{
	$arrResult = array();
	$intI = 0;
	$strFile = '';

	for ($intI = 0; $intI < count($arrKeys_a); $intI++)
	{
		$strFile = forumUsersDir() . basename($arrKeys_a[$intI]) . '.json';
		if (file_exists($strFile))
		{
			$arrResult[] = forumMemberPublic(json_decode(file_get_contents($strFile), true));
		}
	}

	return $arrResult;
}

// for keepers: how each member last connected, by login name -> { connectedby, lastconnected }. connectedby reads
// "DH" (the sealed connection, its keys exchanged), "PSK" (the sealed connection under the pre-shared key) or
// "No DH", then how the login was proved: keys (the signature),
// password, or token (a login passed on by a related site). A member who has not logged in since this was kept is
// not in the list.
function forumMembersConnected()
{
	$arrFiles = @scandir(forumUsersDir());
	$arrResult = array();
	$intI = 0;
	$arrUser = null;
	$strConnection = '';
	$strProvedBy = '';

	if (is_array($arrFiles))
	{
		for ($intI = 0; $intI < count($arrFiles); $intI++)
		{
			if (substr($arrFiles[$intI], -5) == '.json')
			{
				$arrUser = json_decode(file_get_contents(forumUsersDir() . $arrFiles[$intI]), true);
				if (is_array($arrUser) && isset($arrUser['username']) && isset($arrUser['connected']) && is_array($arrUser['connected']))
				{
					$strConnection = (isset($arrUser['connected']['connection']) && ($arrUser['connected']['connection'] === 'dh')) ? 'DH' : 'No DH';
					if (isset($arrUser['connected']['connection']) && ($arrUser['connected']['connection'] === 'psk'))
					{
						$strConnection = 'PSK';
					}
					$strProvedBy = (isset($arrUser['connected']['provedby']) && in_array($arrUser['connected']['provedby'], array('keys', 'password', 'token'))) ? $arrUser['connected']['provedby'] : '';
					$arrResult[$arrUser['username']] = array('connectedby' => $strConnection . ((strlen($strProvedBy) > 0) ? (', ' . $strProvedBy) : ''), 'lastconnected' => isset($arrUser['connected']['datetime']) ? (string)$arrUser['connected']['datetime'] : '');
				}
			}
		}
	}

	return $arrResult;
}

// a member's messages of one folder, newest first

function forumMessagesOf($strUserKey_a, $strFolder_a)
{
	$arrFiles = glob(forumDir('messages/' . $strUserKey_a) . '*.json');
	$arrResult = array();
	$intI = 0;
	$arrMessage = null;

	if (is_array($arrFiles))
	{
		for ($intI = 0; $intI < count($arrFiles); $intI++)
		{
			$arrMessage = json_decode(file_get_contents($arrFiles[$intI]), true);
			if (is_array($arrMessage) && ($arrMessage['folder'] === $strFolder_a))
			{
				$arrResult[] = $arrMessage;
			}
		}
	}
	usort($arrResult, 'forumByCreatedDesc');

	return $arrResult;
}

function forumNow()
{
	return gmdate("Y-m-d H:i:s");
}

// a page of a list: { items, page, pages, total }; "all" = everything on one page (the desktop's listers page for
// themselves), "last" = the last page

// a page of a list as the desktop's listers ask for one: content { offset, limit } (limit: the settings' page size when
// not given, at most FORUM_LISTMAX); intPick_a, where it is not -1, is an item whose page is wanted in place of the
// offset; past the end, the last page that has items. Answers { items, offset, limit, total }
function forumPage($arrAll_a, $arrContent_a, $intPick_a)
{
	$intTotal = count($arrAll_a);
	$intLimit = isset($arrContent_a['limit']) ? (int)$arrContent_a['limit'] : (int)forumSettings()['pagesize'];
	$intOffset = isset($arrContent_a['offset']) ? (int)$arrContent_a['offset'] : 0;

	$intLimit = max(1, min(FORUM_LISTMAX, $intLimit));
	$intOffset = max(0, $intOffset);
	if ($intPick_a >= 0)
	{
		$intOffset = (int)(floor($intPick_a / $intLimit) * $intLimit);
	}
	if ($intTotal == 0)
	{
		$intOffset = 0;
	}
	else if ($intOffset >= $intTotal)
	{
		$intOffset = (int)(floor(($intTotal - 1) / $intLimit) * $intLimit);
	}

	return array('items' => array_values(array_slice($arrAll_a, $intOffset, $intLimit)), 'offset' => $intOffset, 'limit' => $intLimit, 'total' => $intTotal);
}

// a post by its guid: the thread folders are walked (the guid carries no thread), null when there is none

function forumPostByGuid($strGuid_a)
{
	$arrDirs = glob(forumDir('posts') . '*', GLOB_ONLYDIR);
	$arrResult = null;
	$intI = 0;
	$intJ = 0;
	$arrPosts = null;

	if ((strlen($strGuid_a) > 0) && is_array($arrDirs))
	{
		for ($intI = 0; ($intI < count($arrDirs)) && ($arrResult === null); $intI++)
		{
			$arrPosts = forumPostsOf(basename($arrDirs[$intI]));
			for ($intJ = 0; ($intJ < count($arrPosts)) && ($arrResult === null); $intJ++)
			{
				if ($arrPosts[$intJ]['guid'] === $strGuid_a)
				{
					$arrResult = $arrPosts[$intJ];
				}
			}
		}
	}

	return $arrResult;
}

function forumPostCountOf($strUserKey_a)
{
	$arrDirs = glob(forumDir('posts') . '*', GLOB_ONLYDIR);
	$intResult = 0;
	$intI = 0;
	$intJ = 0;
	$arrPosts = null;

	if (is_array($arrDirs))
	{
		for ($intI = 0; $intI < count($arrDirs); $intI++)
		{
			$arrPosts = forumPostsOf(basename($arrDirs[$intI]));
			for ($intJ = 0; $intJ < count($arrPosts); $intJ++)
			{
				if (($arrPosts[$intJ]['author'] === $strUserKey_a) && !$arrPosts[$intJ]['deleted'])
				{
					$intResult++;
				}
			}
		}
	}

	return $intResult;
}

function forumPostNextNumber($strThread_a)
{
	$arrFiles = glob(forumDir('posts/' . $strThread_a) . '*.json');
	return (is_array($arrFiles) ? count($arrFiles) : 0) + 1;
}

function forumPostPath($strThread_a, $intNumber_a)
{
	return forumDir('posts/' . $strThread_a) . str_pad((string)$intNumber_a, 6, '0', STR_PAD_LEFT) . '.json';
}

// a post as the page sees it: the author's login name added (profiles and messages go by it), the key kept server-side

function forumPostPublic($arrPost_a)
{
	global $g_strUserKey;
	$arrResult = $arrPost_a;
	$strFile = forumUsersDir() . basename($arrPost_a['author']) . '.json';
	$arrUser = file_exists($strFile) ? json_decode(file_get_contents($strFile), true) : null;

	$arrResult['authoruser'] = is_array($arrUser) ? $arrUser['username'] : '';
	$arrResult['authorname'] = is_array($arrUser) ? $arrUser['alias'] : $arrPost_a['authorname'];
	$arrResult['mine'] = ($arrPost_a['author'] === $g_strUserKey);
	unset($arrResult['author']);

	return $arrResult;
}

// a post as its row in the thread's list sees it: as the page sees it (forumPostPublic), but its start as plain words
// (excerpt) in place of its text
function forumPostSummary($arrPost_a)
{
	$arrResult = forumPostPublic($arrPost_a);

	$arrResult['excerpt'] = forumExcerpt($arrPost_a);
	unset($arrResult['text']);

	return $arrResult;
}

// a thread's posts in order

function forumPostsOf($strThread_a)
{
	$arrFiles = glob(forumDir('posts/' . $strThread_a) . '*.json');
	$arrResult = array();
	$intI = 0;
	$arrPost = null;

	if (is_array($arrFiles))
	{
		sort($arrFiles);
		for ($intI = 0; $intI < count($arrFiles); $intI++)
		{
			$arrPost = json_decode(file_get_contents($arrFiles[$intI]), true);
			if (is_array($arrPost))
			{
				$arrResult[] = $arrPost;
			}
		}
	}

	return $arrResult;
}

function forumSafeGuid($strGuid_a)
{
	return preg_match('/^[0-9a-f]{32}$/', (string)$strGuid_a) ? (string)$strGuid_a : '';
}

// a file name as kept: the base name, odd characters out, never empty

function forumSafeName($strName_a)
{
	$strResult = preg_replace('/[^A-Za-z0-9._ \-]/', '_', basename(str_replace('\\', '/', (string)$strName_a)));
	$strResult = trim($strResult, '. ');
	if (strlen($strResult) == 0)
	{
		$strResult = 'file';
	}
	return forumClip($strResult, 100);
}

// the server's limits: settings.json over the defaults

function forumSettings()
{
	static $arrCache = null;
	$strFile = forumDir('') . 'settings.json';
	$arrRead = null;

	if ($arrCache === null)
	{
		$arrCache = array('attachmentmax' => FORUM_ATTACHMENTMAX, 'attachmentkinds' => FORUM_ATTACHMENTKINDS, 'pagesize' => FORUM_PAGESIZE);
		if (file_exists($strFile))
		{
			$arrRead = json_decode(file_get_contents($strFile), true);
			if (is_array($arrRead))
			{
				$arrCache = array_merge($arrCache, $arrRead);
			}
		}
	}

	return $arrCache;
}

function forumSize($intBytes_a)
{
	$strResult = $intBytes_a . ' bytes';
	if ($intBytes_a >= 1048576)
	{
		$strResult = round($intBytes_a / 1048576, 1) . ' MB';
	}
	else if ($intBytes_a >= 1024)
	{
		$strResult = round($intBytes_a / 1024) . ' KB';
	}
	return $strResult;
}

// a little of the text around the first match

function forumSnippet($strText_a, $strWords_a)
{
	$intAt = strpos(strtolower($strText_a), $strWords_a);
	$intFrom = max(0, (($intAt === false) ? 0 : $intAt) - 60);
	return (($intFrom > 0) ? '...' : '') . substr(str_replace("\n", ' ', $strText_a), $intFrom, 160) . ((strlen($strText_a) > $intFrom + 160) ? '...' : '');
}

// what the System board's threads are written from, as a stamp: the files' names (as the site knows them) and what
// they say, line endings aside. The same on every machine that holds the same files, so the threads the repo ships
// are not written again on a fresh copy; it changes when a file is added, taken away or says something else
function forumSystemFilesStamp()
{
	$arrNames = array('aboutforum.txt', 'about.txt', 'privacy.txt', 'terms.txt', 'etiquette.txt');
	$strRoot = dirname(dirname(__FILE__));
	$arrFound = array_merge(glob($strRoot . '/help/*/*.txt') ?: array(), glob(dirname(__FILE__) . '/pages/*/*.txt') ?: array());
	$arrFiles = glob(dirname(__FILE__) . '/pages/technical-*.txt') ?: array();
	$strResult = '';
	$intI = 0;

	for ($intI = 0; $intI < count($arrFound); $intI++)
	{
		if (in_array(basename($arrFound[$intI]), $arrNames))
		{
			$arrFiles[] = $arrFound[$intI];
		}
	}
	sort($arrFiles);
	for ($intI = 0; $intI < count($arrFiles); $intI++)
	{
		$strResult .= str_replace('\\', '/', substr($arrFiles[$intI], strlen($strRoot))) . ':' . md5(str_replace("\r", '', (string)file_get_contents($arrFiles[$intI]))) . "\n";
	}

	return md5($strResult);
}

// one of the System board's pages for a language: the forum's own (forum/pages/<language>/<name>.txt) where there is
// one, else the shell's help (help/<language>/<name>.txt); '' when neither is there
function forumSystemPage($strLanguage_a, $strName_a)
{
	$strOwn = dirname(__FILE__) . '/pages/' . $strLanguage_a . '/' . $strName_a . '.txt';
	$strHelp = dirname(dirname(__FILE__)) . '/help/' . $strLanguage_a . '/' . $strName_a . '.txt';
	$strResult = '';

	if (is_file($strOwn))
	{
		$strResult = file_get_contents($strOwn);
	}
	else if (is_file($strHelp))
	{
		$strResult = file_get_contents($strHelp);
	}

	return trim(str_replace("\r", "", $strResult));
}

// the System board's threads as their files have them: array of array('guid', 'title', 'posts' => the texts)
function forumSystemThreads()
{
	global $g_arrRTLLanguages;
	$arrNames = array('about', 'privacy', 'terms', 'etiquette');
	$arrDirs = glob(dirname(dirname(__FILE__)) . '/help/*', GLOB_ONLYDIR);
	$arrLanguages = array('english');
	$arrPages = array();
	$arrTechnical = array();
	$arrFiles = glob(dirname(__FILE__) . '/pages/technical-*.txt');
	$arrParts = null;
	$strLanguage = '';
	$strPart = '';
	$strHeading = '';
	$strForum = '';
	$intI = 0;
	$intJ = 0;

	if (is_array($arrDirs))
	{
		sort($arrDirs);
		for ($intI = 0; $intI < count($arrDirs); $intI++)
		{
			$strLanguage = basename($arrDirs[$intI]);
			if (($strLanguage !== 'english') && ($strLanguage !== 'default'))
			{
				$arrLanguages[] = $strLanguage;
			}
		}
	}
	for ($intI = 0; $intI < count($arrLanguages); $intI++)
	{
		$arrParts = array();
		for ($intJ = 0; $intJ < count($arrNames); $intJ++)
		{
			$strPart = forumSystemPage($arrLanguages[$intI], $arrNames[$intJ]);
			if (strlen($strPart) > 0)
			{
				$arrParts[] = $strPart;
			}
		}
		if (count($arrParts) > 0)
		{
			// the language's name heads its post. A right-to-left language's pages are written as the shell shows them
			// (every character laid right to left, the words of other scripts written backwards in the file): after the
			// heading comes the wiki's change of direction, a line  - - rtl - - , and the page's text is then a div
			// drawn the shell's way (its rtlo class) - the heading and the text each read right
$strHeading = ($arrLanguages[$intI] === 'chineset') ? 'Chinese (Traditional)' : ucfirst($arrLanguages[$intI]);
			// About Cyborg Forums comes first, ahead of the shell's own About (the forum is built on it): the language's own
			// (forum/pages/<language>/aboutforum.txt) or else the English one, read left to right - ahead of the change
			// of direction
			$strForum = forumSystemPage($arrLanguages[$intI], 'aboutforum');
			if (strlen($strForum) == 0)
			{
				$strForum = forumSystemPage('english', 'aboutforum');
			}
			$arrPages[] = forumCleanText('=' . $strHeading . "=\n\n" . ((strlen($strForum) > 0) ? ($strForum . "\n\n- - - -\n\n") : '') . (in_array($arrLanguages[$intI], $g_arrRTLLanguages) ? "- - rtl - -\n" : '') . implode("\n\n- - - -\n\n", $arrParts));
		}
	}
	if (is_array($arrFiles))
	{
		sort($arrFiles);
		for ($intI = 0; $intI < count($arrFiles); $intI++)
		{
			$arrTechnical[] = forumCleanText(trim(file_get_contents($arrFiles[$intI])));
		}
	}

	return array(
		array('guid' => md5('forum system pages'), 'title' => 'About, Privacy, Terms, Etiquette', 'posts' => $arrPages),
		array('guid' => md5('forum system technical'), 'title' => 'What this forum is, and how to use it', 'posts' => $arrTechnical)
	);
}

// both System board threads were written from the files as they are now (forumSystemFilesStamp)
function forumSystemThreadsUnchanged($strFiles_a)
{
	$arrGuids = array(md5('forum system pages'), md5('forum system technical'));
	$arrExisting = null;
	$strFile = '';
	$blnResult = true;
	$intI = 0;

	for ($intI = 0; $intI < count($arrGuids); $intI++)
	{
		$strFile = forumDir('threads/' . FORUM_SYSTEMBOARD) . $arrGuids[$intI] . '.json';
		$arrExisting = file_exists($strFile) ? json_decode(file_get_contents($strFile), true) : null;
		if (!is_array($arrExisting) || !isset($arrExisting['files']) || ($arrExisting['files'] !== $strFiles_a))
		{
			$blnResult = false;
		}
	}

	return $blnResult;
}

function forumThreadByGuid($strGuid_a)
{
	$arrFiles = (strlen($strGuid_a) > 0) ? glob(forumDir('threads') . '*/' . $strGuid_a . '.json') : array();
	$arrResult = null;

	if (is_array($arrFiles) && (count($arrFiles) > 0))
	{
		$arrResult = json_decode(file_get_contents($arrFiles[0]), true);
	}

	return $arrResult;
}

// the thread's post count (the removed ones left out) written back

// a thread as the page sees it: whether it is this member's, the author's key kept server-side
function forumThreadPublic($arrThread_a)
{
	global $g_strUserKey;
	$arrResult = $arrThread_a;
	$arrResult['mine'] = ($arrThread_a['author'] === $g_strUserKey);
	unset($arrResult['author']);
	return $arrResult;
}

function forumThreadRecount($arrThread_a)
{
	$arrPosts = forumPostsOf($arrThread_a['guid']);
	$intCount = 0;
	$intI = 0;

	for ($intI = 0; $intI < count($arrPosts); $intI++)
	{
		if (!$arrPosts[$intI]['deleted'])
		{
			$intCount++;
		}
	}
	$arrThread_a['posts'] = $intCount;
	forumWriteJSON(forumDir('threads/' . $arrThread_a['board']) . $arrThread_a['guid'] . '.json', $arrThread_a);
}

function forumThreadsOf($strBoard_a)
{
	$arrFiles = glob(forumDir('threads/' . $strBoard_a) . '*.json');
	$arrResult = array();
	$intI = 0;
	$arrThread = null;

	if (is_array($arrFiles))
	{
		for ($intI = 0; $intI < count($arrFiles); $intI++)
		{
			$arrThread = json_decode(file_get_contents($arrFiles[$intI]), true);
			if (is_array($arrThread))
			{
				$arrResult[] = $arrThread;
			}
		}
	}

	return $arrResult;
}

function forumUsersDir()
{
	global $g_strServerUsersDir;
	return $g_strServerUsersDir;
}

function forumWriteJSON($strFile_a, $arrData_a)
{
	file_put_contents($strFile_a, json_encode($arrData_a), LOCK_EX);
}

?>
