<?php

// command line only: requested over the web this script does nothing
$g_blnCommandLine = (PHP_SAPI === "cli");

// the Forum's server side and the shell's lockdown, over HTTP against one php -S server serving a copy of the shell with
// forum/ laid over it and deploy/lockdown.json as system/lockdown.json (run-tests.sh sets that up): the lockdown's
// command list and terms, sign-up through the gate's commands, then the forum's own operations through "app forum":
// boards, threads, posts, edits and ownership, attachments and their limits, the file served, messages, contacts,
// reports, search, and what only a keeper may do.
// usage: php test-forum-app.php <base url> <site dir>
// PHP 5.4 compatible

$g_intPassed = 0;
$g_intFailed = 0;
$g_strCookie = "";
$g_strDeviceKey = "";		// the page sends its device key with every request; the server puts the login back from it

function check($blnCondition_a, $strName_a, $strDetail_a = "")
{
	global $g_intPassed;
	global $g_intFailed;
	if ($blnCondition_a)
	{
		$g_intPassed++;
		echo "  PASS  " . $strName_a . "\n";
	}
	else
	{
		$g_intFailed++;
		echo "  FAIL  " . $strName_a . "\n        " . $strDetail_a . "\n";
	}
}

// a command posted the way the page does it; the reply flattened: message, content, error and every metadata entry
function command($strBaseURL_a, $strCommand_a, $arrParameters_a, $arrMetadata_a)
{
	global $g_strCookie;
	global $g_strDeviceKey;
	$arrResult = array("error" => "no reply", "message" => "", "content" => "");
	$arrParams = array();
	if ((strlen($g_strDeviceKey) > 0) && !isset($arrMetadata_a["devicekey"]))
	{
		$arrMetadata_a["devicekey"] = $g_strDeviceKey;
	}
	foreach ($arrParameters_a as $strName => $strValue)
	{
		$arrParams[] = array("name" => $strName, "value" => $strValue);
	}
	$arrMeta = array();
	foreach ($arrMetadata_a as $strName => $strValue)
	{
		$arrMeta[] = array("name" => $strName, "value" => $strValue);
	}
	$strHeaders = "Content-Type: application/json; charset=utf-8\r\n";
	if (strlen($g_strCookie) > 0)
	{
		$strHeaders .= "Cookie: " . $g_strCookie . "\r\n";
	}
	$strBody = @file_get_contents($strBaseURL_a . 'index.php', false, stream_context_create(array("http" => array("method" => "POST", "header" => $strHeaders, "content" => json_encode(array("metadata" => $arrMeta, "command" => $strCommand_a, "parameters" => $arrParams)), "ignore_errors" => true, "timeout" => 30))));
	if (isset($http_response_header))
	{
		foreach ($http_response_header as $strHeader)
		{
			if (preg_match('/^Set-Cookie:\s*(PHPSESSID=[^;]+)/i', $strHeader, $arrMatch))
			{
				$g_strCookie = $arrMatch[1];
			}
		}
	}
	$arrJSON = json_decode((string)$strBody, true);
	if (is_array($arrJSON))
	{
		$arrResult = array("error" => "", "result" => isset($arrJSON["result"]) ? $arrJSON["result"] : -1, "message" => isset($arrJSON["message"]) ? $arrJSON["message"] : "", "content" => (isset($arrJSON["results"][0])) ? $arrJSON["results"][0] : "");
		if (isset($arrJSON["metadata"]) && is_array($arrJSON["metadata"]))
		{
			foreach ($arrJSON["metadata"] as $arrItem)
			{
				$arrResult[$arrItem["name"]] = $arrItem["value"];
			}
		}
	}
	return $arrResult;
}

// "app forum <op>" with a JSON content; the content of the reply decoded when it is JSON
function forum($strBaseURL_a, $strOp_a, $strP3_a, $strR_a, $arrContent_a)
{
	$arrReply = command($strBaseURL_a, "app forum " . $strOp_a, array("p1" => "forum", "p2" => $strOp_a, "p3" => $strP3_a, "r" => $strR_a, "content" => ($arrContent_a === null) ? "" : json_encode($arrContent_a)), array());
	$arrReply["data"] = json_decode($arrReply["content"], true);
	return $arrReply;
}

// every post of a thread, whole: the thread's list pages and holds no texts; a post is fetched by itself (post)
function forumWhole($strBaseURL_a, $strThread_a)
{
	$arrResult = array();
	$arrList = forum($strBaseURL_a, "thread", $strThread_a, "", array("offset" => 0, "limit" => 200));
	$arrItem = null;

	foreach ($arrList["data"]["items"] as $arrItem)
	{
		$arrResult[] = forum($strBaseURL_a, "post", $strThread_a, "", array("post" => $arrItem["guid"]))["data"];
	}

	return $arrResult;
}

// a GET of an attachment, the way an <img> fetches it: status, content type, body
function fetchFile($strBaseURL_a, $strGuid_a)
{
	global $g_strCookie;
	$arrResult = array("status" => 0, "type" => "", "body" => "");
	$strBody = @file_get_contents($strBaseURL_a . 'index.php?commandline=' . rawurlencode('app forum file') . '&p1=forum&p2=file&p3=' . rawurlencode($strGuid_a), false, stream_context_create(array("http" => array("method" => "GET", "header" => "Cookie: " . $g_strCookie . "\r\n", "ignore_errors" => true, "timeout" => 30))));
	if (isset($http_response_header))
	{
		foreach ($http_response_header as $strHeader)
		{
			if (preg_match('/^HTTP\/\S+\s+(\d+)/', $strHeader, $arrMatch)) { $arrResult["status"] = (int)$arrMatch[1]; }
			if (preg_match('/^Content-Type:\s*(.*)$/i', $strHeader, $arrMatch)) { $arrResult["type"] = trim($arrMatch[1]); }
		}
	}
	$arrResult["body"] = (string)$strBody;
	return $arrResult;
}

// a login as the page does it: the device key kept and sent from then on, the cookie validated (that is what puts the
// login in the server's session, which the plain GET of an attachment relies on)
function login($strBaseURL_a, $strUser_a, $strPass_a)
{
	global $g_strCookie;
	global $g_strDeviceKey;
	$g_strCookie = "";
	$g_strDeviceKey = "";
	$arrReply = command($strBaseURL_a, "login", array("p1" => $strUser_a, "p2" => $strPass_a), array());
	if (isset($arrReply["devicekey"]))
	{
		$g_strDeviceKey = $arrReply["devicekey"];
		command($strBaseURL_a, "validatecookie", array("p1" => $g_strDeviceKey), array());
	}
	return $arrReply;
}

if ($g_blnCommandLine)
{
	echo "Forum: the server side over HTTP, under the lockdown\n";
	$strURL = isset($argv[1]) ? $argv[1] : 'http://127.0.0.1:8800/';
	$strDir = isset($argv[2]) ? rtrim($argv[2], '/') . '/' : '';

	// a keeper with a known password (julian is in READONLY_MAINTAINERS)
	$arrKeeper = json_decode(file_get_contents($strDir . 'users/julian.json'), true);
	$arrKeeper['password'] = password_hash('Keeper123', PASSWORD_DEFAULT);
	$arrKeeper['isactive'] = true;
	file_put_contents($strDir . 'users/julian.json', json_encode($arrKeeper));

	// ---- the lockdown
	$arrReply = command($strURL, "help", array(), array());
	check($arrReply["error"] === "", "a listed command (help) runs", json_encode($arrReply));
	$arrReply = command($strURL, "save", array("f1" => "x.txt", "content" => "hi"), array());
	check(($arrReply["error"] !== "") && (strpos($arrReply["error"], "not available") !== false), "an unlisted command (save) is refused with ERR_COMMANDLOCKED", json_encode($arrReply));
	$arrReply = command($strURL, "spaces", array(), array());
	check($arrReply["error"] !== "", "spaces is refused too: members have no spaces here", json_encode($arrReply));

	$arrTerms = command($strURL, "terms", array(), array());
	check(($arrTerms["error"] === "") && (strpos($arrTerms["content"], "Be nice") !== false) && isset($arrTerms["version"]) && (strlen($arrTerms["version"]) == 32), "terms gives the text and its version", json_encode($arrTerms));

	$strUser = "fm" . substr(md5(uniqid('', true)), 0, 8);
	$strUser2 = "fn" . substr(md5(uniqid('', true)), 0, 8);
	$arrReply = command($strURL, "register", array("p1" => $strUser, "p2" => "Password123", "p3" => "Fay"), array());
	check(($arrReply["error"] !== "") && (strpos($arrReply["error"], "terms") !== false), "register without the terms accepted is refused", json_encode($arrReply));
	$arrReply = command($strURL, "register", array("p1" => $strUser, "p2" => "Password123", "p3" => "Fay"), array("terms" => "wrongversion"));
	check($arrReply["error"] !== "", "register quoting a stale version is refused", json_encode($arrReply));
	$arrReply = command($strURL, "register", array("p1" => $strUser, "p2" => "Password123", "p3" => "Fay"), array("terms" => $arrTerms["version"]));
	check($arrReply["error"] === "", "register with the current terms version makes the account", json_encode($arrReply));
	$arrReply = command($strURL, "register", array("p1" => $strUser2, "p2" => "Password123", "p3" => "Ned"), array("terms" => $arrTerms["version"]));
	check($arrReply["error"] === "", "a second member", json_encode($arrReply));
	$arrFiles = glob($strDir . 'users/*.json');
	$blnRecorded = false;
	foreach ($arrFiles as $strFile)
	{
		$arrJSON = json_decode(file_get_contents($strFile), true);
		if (is_array($arrJSON) && isset($arrJSON['username']) && ($arrJSON['username'] === $strUser) && isset($arrJSON['terms']) && ($arrJSON['terms'] === $arrTerms["version"])) { $blnRecorded = true; }
	}
	check($blnRecorded, "the account records the terms version it accepted");

	// ---- a member in
	$arrReply = forum($strURL, "settings", "", "", null);
	check($arrReply["error"] !== "", "the forum answers nothing to a browser that is not logged in", json_encode($arrReply));
	$arrReply = login($strURL, $strUser, "Password123");
	check($arrReply["error"] === "", "login", json_encode($arrReply));
	$arrReply = forum($strURL, "settings", "", "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["me"]["username"] === $strUser) && ($arrReply["data"]["keeper"] === false) && ($arrReply["data"]["attachmentmax"] > 0), "settings: who this is, not a keeper, the limits", json_encode($arrReply));

	// ---- boards and threads
	// the repo ships the System board's two threads written (5 Dec): a fresh copy writes none of their files again
	$strShipped = "";
	if ($strDir !== "")
	{
		foreach (array_merge(glob($strDir . "system/forum/threads/system/*.json"), glob($strDir . "system/forum/posts/*/*.json")) as $strShippedFile) { $strShipped .= $strShippedFile . ":" . md5_file($strShippedFile) . ":" . filemtime($strShippedFile) . "\n"; }
	}
	$arrReply = forum($strURL, "boards", "", "", null);
	check(($arrReply["error"] === "") && (count($arrReply["data"]["items"]) >= 1) && ($arrReply["data"]["items"][0]["code"] === "general") && ($arrReply["data"]["total"] === count($arrReply["data"]["items"])), "a fresh site has its General board", json_encode($arrReply));

	if ($strDir !== "")
	{
		$strNow = "";
		clearstatcache();
		foreach (array_merge(glob($strDir . "system/forum/threads/system/*.json"), glob($strDir . "system/forum/posts/*/*.json")) as $strShippedFile) { $strNow .= $strShippedFile . ":" . md5_file($strShippedFile) . ":" . filemtime($strShippedFile) . "\n"; }
		check((substr_count($strShipped, "\n") >= 35) && ($strShipped === $strNow), "the System board's threads come with the repo (2 threads, 33 posts) and reading the boards on a fresh copy writes none of them again", substr_count($strShipped, "\n") . " files shipped");
	}

	// ---- the System board: the forum's own, written from files
	$arrSystem = $arrReply["data"]["items"][count($arrReply["data"]["items"]) - 1];
	check(($arrSystem["code"] === "system") && ($arrSystem["threads"] === 2), "the System board is listed last with its two threads", json_encode($arrSystem));
	$arrReply = forum($strURL, "threads", "system", "1", null);
	$strPages = "";
	$strTechnical = "";
	$blnFlags = (count($arrReply["data"]["items"]) === 2);
	foreach ($arrReply["data"]["items"] as $arrItem)
	{
		$blnFlags = $blnFlags && ($arrItem["locked"] === true) && ($arrItem["pinned"] === true) && ($arrItem["authorname"] === "System");
		if ($arrItem["title"] === "About, Privacy, Terms, Etiquette") { $strPages = $arrItem["guid"]; }
		if ($arrItem["title"] === "What this forum is, and how to use it") { $strTechnical = $arrItem["guid"]; }
	}
	check($blnFlags && ($strPages !== "") && ($strTechnical !== ""), "both threads are there, pinned and locked, by System", json_encode($arrReply));
	$intLanguages = count(array_filter(glob($strDir . "help/*", GLOB_ONLYDIR), function($strPath_a) { return (basename($strPath_a) !== "default"); }));
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 0, "limit" => 200));
	$arrWhole = forumWhole($strURL, $strPages);
	$strFirst = $arrWhole[0]["text"];
	check(($arrReply["data"]["total"] === $intLanguages) && ($intLanguages >= 31), "the pages thread has one post per language the help has (" . $intLanguages . ")", json_encode($arrReply["data"]["total"]));
	// About Cyborg Forums comes first and ends by saying what it is built on; the shell's own About follows it (5 Dec)
	$intF = strpos($strFirst, "Welcome to Cyborg Forums!");
	$intB = strpos($strFirst, "Cyborg Forums is built on CyborgShell");
	$intA = strpos($strFirst, "Welcome to CyborgShell");
	check(($intF !== false) && ($intF < 20) && ($intB > $intF) && ($intA > $intB), "the first post opens with About Cyborg Forums, which ends by saying it is built on CyborgShell; the shell's About comes after it", substr($strFirst, 0, 60));
	$intP = strpos($strFirst, "Privacy Policy");
	$intT = strpos($strFirst, "Terms & Conditions");
	$intE = strpos($strFirst, "Etiquette\n");
	check((strpos($strFirst, "=English=") === 0) && ($intA !== false) && ($intP > $intA) && ($intT > $intP) && ($intE > $intT), "the first post is English: about, privacy, terms, etiquette joined in that order", substr($strFirst, 0, 80));
	check((strpos($strFirst, "This is a forum: members post") !== false) && (strpos($strFirst, "cannot contact eachother") === false) && (strpos($strFirst, "two pictures") !== false) && (strpos($strFirst, "Be lawful.\nBe nice.") !== false), "with the forum's own wording where the shell's is wrong for a forum, and the two lines");
	$blnOthers = true;
	$arrSeen = array();
	foreach ($arrWhole as $arrItem)
	{
		$blnOthers = $blnOthers && ($arrItem["authorname"] === "System") && (strlen($arrItem["text"]) > 500) && (substr_count($arrItem["text"], "- - - -") === 4) && (strpos($arrItem["text"], "Welcome to Cyborg Forums!") !== false) && !isset($arrSeen[md5($arrItem["text"])]);
		$arrSeen[md5($arrItem["text"])] = true;
	}
	check($blnOthers, "every language's post has About Cyborg Forums and its four pages, no two the same");
	$blnTurned = true;
	foreach ($arrWhole as $arrItem)
	{
		if (strpos($arrItem["text"], "- - rtl - -") !== false)
		{
			$blnTurned = $blnTurned && (strpos($arrItem["text"], "Cyborg Forums is built on CyborgShell") < strpos($arrItem["text"], "- - rtl - -"));
		}
	}
	check($blnTurned, "in a right-to-left language's post About Cyborg Forums (English, left to right) comes before the change of direction");

	// ---- paging (5 Dec): a list asks for a page (offset, limit) and gets that page and the count; a thread's list holds
	// no texts, each post's start as plain words (excerpt) - a post's text is fetched by itself (post)
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 10, "limit" => 5));
	check(($arrReply["error"] === "") && (count($arrReply["data"]["items"]) === 5) && ($arrReply["data"]["offset"] === 10) && ($arrReply["data"]["limit"] === 5) && ($arrReply["data"]["total"] === $intLanguages) && ($arrReply["data"]["items"][0]["number"] === 11), "a thread's posts come a page at a time: the page asked for and the count", json_encode(array($arrReply["data"]["offset"], $arrReply["data"]["limit"], $arrReply["data"]["total"])));
	check(!isset($arrReply["data"]["items"][0]["text"]) && (strlen($arrReply["data"]["items"][0]["excerpt"]) > 0) && (strlen($arrReply["data"]["items"][0]["excerpt"]) < 800) && (strpos($arrReply["data"]["items"][0]["excerpt"], "=") === false), "the list holds no texts: each post's start as plain words", $arrReply["data"]["items"][0]["excerpt"]);
	check(strlen(json_encode($arrReply["data"])) < 12000, "so a page of the System thread is small (" . strlen(json_encode($arrReply["data"])) . " bytes for 5 posts)");
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 0, "limit" => 10, "pick" => "last"));
	check(($arrReply["data"]["offset"] === (int)(floor(($intLanguages - 1) / 10) * 10)) && ($arrReply["data"]["pick"]["number"] === $intLanguages), "pick: the page of the post asked for (the newest here) in place of the offset", json_encode(array($arrReply["data"]["offset"], $arrReply["data"]["pick"]["number"])));
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 0, "limit" => 10, "pick" => "0123456789abcdef0123456789abcdef", "fallback" => "first"));
	check(($arrReply["data"]["offset"] === 0) && ($arrReply["data"]["pick"]["number"] === 1), "a post that is not there: the fallback picked", json_encode($arrReply["data"]["pick"]));
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 500, "limit" => 10));
	check(($arrReply["data"]["offset"] === (int)(floor(($intLanguages - 1) / 10) * 10)) && (count($arrReply["data"]["items"]) > 0), "past the end: the last page that has posts", json_encode($arrReply["data"]["offset"]));
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 0, "limit" => 10, "search" => "Willkommen"));
	check(($arrReply["data"]["total"] === 1) && (strpos($arrReply["data"]["items"][0]["excerpt"], "German") === 0), "the list's search is the server's: through the posts' texts", json_encode($arrReply["data"]["total"]));
	$arrReply = forum($strURL, "thread", $strPages, "", array("offset" => 0, "limit" => 100000));
	check($arrReply["data"]["limit"] === 200, "a page is at most 200 rows", json_encode($arrReply["data"]["limit"]));
	$arrReply = forum($strURL, "post", $strPages, "", array("post" => "0123456789abcdef0123456789abcdef"));
	check($arrReply["error"] !== "", "post: a post that is not in the thread is refused", json_encode($arrReply));
	$arrReply = forum($strURL, "threads", "system", "", array("offset" => 0, "limit" => 1, "order" => array(array("fieldname" => "TITLE", "ascending" => false))));
	check((count($arrReply["data"]["items"]) === 1) && ($arrReply["data"]["total"] === 2) && ($arrReply["data"]["items"][0]["title"] === "What this forum is, and how to use it"), "threads: paged and put in the order the list asks for (by title, descending)", json_encode($arrReply["data"]));

	$arrWhole = forumWhole($strURL, $strTechnical);
	$arrReply = forum($strURL, "thread", $strTechnical, "", null);
	check(($arrReply["data"]["total"] === 2) && (strpos($arrWhole[0]["text"], "One entry point: index.php") !== false) && (strpos($arrWhole[1]["text"], "as long as it is lawful") !== false), "the technical thread is English only: how it is built, and how to use it", json_encode($arrReply["data"]["total"]));
	$arrReply = forum($strURL, "newthread", "", "", array("board" => "system", "title" => "Mine", "text" => "y"));
	check(($arrReply["error"] !== "") && (strpos($arrReply["error"], "keepers") !== false), "a member cannot start a thread on the System board", json_encode($arrReply));
	$arrReply = forum($strURL, "reply", "", "", array("thread" => $strPages, "text" => "me too"));
	check(($arrReply["error"] !== "") && (strpos($arrReply["error"], "locked") !== false), "nor reply in its threads", json_encode($arrReply));
	if ($strDir !== "")
	{
		file_put_contents($strDir . "forum/pages/technical-3.txt", "=Added=\n\nA third page.");
		forum($strURL, "boards", "", "", null);
		$arrWhole = forumWhole($strURL, $strTechnical);
		$blnGrew = (count($arrWhole) === 3) && (strpos($arrWhole[2]["text"], "A third page.") !== false);
		unlink($strDir . "forum/pages/technical-3.txt");
		forum($strURL, "boards", "", "", null);
		$arrReply = forum($strURL, "thread", $strTechnical, "", null);
		check($blnGrew && ($arrReply["data"]["total"] === 2), "a page file added or taken away changes the thread the next time the boards are read", json_encode($arrReply["data"]["total"]));
	}

	$arrReply = forum($strURL, "newthread", "", "", array("board" => "nowhere", "title" => "x", "text" => "y"));
	check($arrReply["error"] !== "", "a thread on no board is refused", json_encode($arrReply));
	$arrReply = forum($strURL, "newthread", "", "", array("board" => "general", "title" => "Hello <b>world</b>", "text" => "First post with '''bold''' and <script>alert(1)</script> and <code>kept</code>"));
	check(($arrReply["error"] === "") && isset($arrReply["data"]["guid"]), "a thread started", json_encode($arrReply));
	$strThread = $arrReply["data"]["guid"];
	check($arrReply["data"]["title"] === "Hello world", "the title loses its tags", $arrReply["data"]["title"]);
	$arrReply = forum($strURL, "thread", $strThread, "", null);
	check(($arrReply["error"] === "") && (count($arrReply["data"]["items"]) === 1) && ($arrReply["data"]["items"][0]["number"] === 1) && ($arrReply["data"]["items"][0]["mine"] === true), "the thread has its first post, marked mine", json_encode($arrReply));
	check(strpos($arrReply["data"]["items"][0]["excerpt"], "First post with bold and <script>alert(1)</script> and kept") === 0, "its row: the start as plain words, the wiki's marks out", $arrReply["data"]["items"][0]["excerpt"]);
	$strText = forum($strURL, "post", $strThread, "", array("post" => $arrReply["data"]["items"][0]["guid"]))["data"]["text"];
	check((strpos($strText, "&lt;script&gt;") !== false) && (strpos($strText, "<code>kept</code>") !== false) && (strpos($strText, "'''bold'''") !== false), "the text is stored with HTML neutered, the wiki's code tags and markup kept", $strText);
	check(!isset($arrReply["data"]["items"][0]["author"]) && ($arrReply["data"]["items"][0]["authoruser"] === $strUser), "the author's key never leaves the server; the login name does", json_encode($arrReply["data"]["items"][0]));
	$strPost1 = $arrReply["data"]["items"][0]["guid"];

	$arrReply = forum($strURL, "reply", "", "", array("thread" => $strThread, "text" => "A reply"));
	check(($arrReply["error"] === "") && ($arrReply["data"]["number"] === 2), "a reply is post 2", json_encode($arrReply));
	$strPost2 = $arrReply["data"]["guid"];
	$arrReply = forum($strURL, "threads", "general", "1", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["items"][0]["guid"] === $strThread) && ($arrReply["data"]["items"][0]["posts"] === 2) && ($arrReply["data"]["items"][0]["lastby"] === "Fay"), "the board lists the thread with 2 posts, last by Fay", json_encode($arrReply));
	$arrReply = forum($strURL, "edit", "", "", array("post" => $strPost2, "text" => "A reply, edited"));
	check(($arrReply["error"] === "") && ($arrReply["data"]["text"] === "A reply, edited") && ($arrReply["data"]["edited"] !== ""), "the author edits their post", json_encode($arrReply));

	// ---- attachments
	$arrReply = forum($strURL, "attach", "", "", array("name" => "evil.exe", "data" => base64_encode("MZ")));
	check($arrReply["error"] !== "", "a kind of file the server does not accept is refused", json_encode($arrReply));
	$arrReply = forum($strURL, "attach", "", "", array("name" => "big.txt", "data" => base64_encode(str_repeat("x", 2097153))));
	check(($arrReply["error"] !== "") && (strpos($arrReply["error"], "too big") !== false), "a file over the server's limit is refused", json_encode($arrReply));
	$strPNG = base64_decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==");
	$arrReply = forum($strURL, "attach", "", "", array("name" => "../../dot.png", "data" => base64_encode($strPNG)));
	check(($arrReply["error"] === "") && ($arrReply["data"]["name"] === "dot.png") && ($arrReply["data"]["kind"] === "png"), "a picture is taken, its name reduced to a base name", json_encode($arrReply));
	$strAttachment = $arrReply["data"]["guid"];
	$arrReply = forum($strURL, "reply", "", "", array("thread" => $strThread, "text" => "With a picture [[Image:" . $strAttachment . "|dot]]", "attachments" => array($strAttachment, "0123456789abcdef0123456789abcdef")));
	check(($arrReply["error"] === "") && (count($arrReply["data"]["attachments"]) === 1) && ($arrReply["data"]["attachments"][0]["guid"] === $strAttachment), "a reply claims the member's own upload and nothing else", json_encode($arrReply));
	$arrFile = fetchFile($strURL, $strAttachment);
	check(($arrFile["status"] === 200) && ($arrFile["type"] === "image/png") && ($arrFile["body"] === $strPNG), "the file is served with its type, bytes intact", $arrFile["status"] . " " . $arrFile["type"]);
	$strKeep = $g_strCookie;
	$g_strCookie = "";
	$arrFile = fetchFile($strURL, $strAttachment);
	check($arrFile["status"] === 403, "and not to a browser that is not logged in", (string)$arrFile["status"]);
	$g_strCookie = $strKeep;

	// ---- members, profile, contacts, messages
	$arrReply = forum($strURL, "members", "", "", null);
	$arrNames = array();
	foreach ($arrReply["data"]["items"] as $arrMember) { $arrNames[] = $arrMember["username"]; }
	check(($arrReply["error"] === "") && in_array($strUser, $arrNames) && in_array($strUser2, $arrNames) && !in_array("public", $arrNames), "members lists the members, not the public account", json_encode($arrNames));
	$blnConnectedShown = false;
	foreach ($arrReply["data"]["items"] as $arrMember) { $blnConnectedShown = $blnConnectedShown || array_key_exists("connectedby", $arrMember) || array_key_exists("lastconnected", $arrMember); }
	check(!$blnConnectedShown, "a member is not told how anyone connected", json_encode($arrReply["data"]["items"]));
	$arrReply = forum($strURL, "profile", "-", "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["me"] === true) && ($arrReply["data"]["username"] === $strUser), "profile with p3 '-' (the page's no-p3) is the member's own", json_encode($arrReply));
	$arrReply = forum($strURL, "profile", $strUser2, "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["alias"] === "Ned") && ($arrReply["data"]["posts"] === 0) && ($arrReply["data"]["contact"] === false) && !isset($arrReply["data"]["emailaddress"]), "a profile: display name, post count, no private fields", json_encode($arrReply));
	$arrReply = forum($strURL, "contactadd", "", "", array("user" => $strUser2));
	check(($arrReply["error"] === "") && (count($arrReply["data"]) === 1) && ($arrReply["data"][0]["username"] === $strUser2), "a contact added", json_encode($arrReply));
	$arrReply = forum($strURL, "contactadd", "", "", array("user" => "nobody-here"));
	check($arrReply["error"] !== "", "no such member, no contact", json_encode($arrReply));
	$arrReply = forum($strURL, "send", "", "", array("to" => $strUser2, "subject" => "Hi Ned", "text" => "A message for you"));
	check(($arrReply["error"] === "") && isset($arrReply["data"]["guid"]), "a message sent", json_encode($arrReply));
	$strMessage = $arrReply["data"]["guid"];
	$arrReply = forum($strURL, "messages", "out", "1", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["total"] === 1) && !isset($arrReply["data"]["items"][0]["text"]), "the sender's out folder has it, text left out of the list", json_encode($arrReply));
	$arrReply = forum($strURL, "report", "", "", array("post" => $strPost2, "reason" => "testing the report"));
	check($arrReply["error"] === "", "a post reported", json_encode($arrReply));
	$arrReply = forum($strURL, "reports", "", "", null);
	check($arrReply["error"] !== "", "the reports are not a member's to read", json_encode($arrReply));
	$arrReply = forum($strURL, "lock", "", "", array("thread" => $strThread, "on" => true));
	check($arrReply["error"] !== "", "nor is locking a thread", json_encode($arrReply));
	$arrReply = forum($strURL, "boardsave", "", "", array("boards" => array()));
	check($arrReply["error"] !== "", "nor are the boards", json_encode($arrReply));
	$arrReply = forum($strURL, "search", "", "edited", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["total"] === 1) && ($arrReply["data"]["items"][0]["post"] === $strPost2), "search finds the edited reply", json_encode($arrReply));
	$arrReply = forum($strURL, "members", "", "", array("offset" => 0, "limit" => 1));
	check((count($arrReply["data"]["items"]) === 1) && ($arrReply["data"]["total"] >= 2), "members: a page at a time", json_encode(array(count($arrReply["data"]["items"]), $arrReply["data"]["total"])));
	$arrReply = forum($strURL, "members", "", "", array("offset" => 0, "limit" => 10, "order" => array(array("fieldname" => "CONTACT", "ascending" => false))));
	check(($arrReply["data"]["items"][0]["username"] === $strUser2) && ($arrReply["data"]["items"][0]["contact"] === true), "members: each marked contact or not, ordered by it when asked", json_encode($arrReply["data"]["items"][0]));

	// ---- the second member: ownership
	$arrReply = login($strURL, $strUser2, "Password123");
	$arrReply = forum($strURL, "settings", "", "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["unread"] === 1), "Ned has one unread message", json_encode($arrReply));
	$arrReply = forum($strURL, "message", $strMessage, "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["text"] === "A message for you") && ($arrReply["data"]["fromname"] === "Fay"), "Ned reads it", json_encode($arrReply));
	$arrReply = forum($strURL, "messages", "in", "1", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["unread"] === 0), "and it is read", json_encode($arrReply));

	// ---- a secured message: the page sends an address list (base64) this side cannot read
	$strSealed = base64_encode(str_repeat("address list the server cannot read ", 40));
	$arrReply = forum($strURL, "send", "", "", array("to" => $strUser, "secured" => true, "subject" => "must not be kept", "text" => $strSealed, "attachments" => array("nothing")));
	check(($arrReply["error"] === "") && ($arrReply["data"]["secured"] === true) && ($arrReply["data"]["subject"] === "Secured message") && ($arrReply["data"]["text"] === $strSealed) && (count($arrReply["data"]["attachments"]) === 0), "a secured message is kept as it came: marked secured, no subject of its own, no attachments", json_encode($arrReply));
	$strSecured = $arrReply["data"]["guid"];
	$arrReply = forum($strURL, "messages", "out", "1", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["items"][0]["secured"] === true) && ($arrReply["data"]["items"][0]["subject"] === "Secured message") && !isset($arrReply["data"]["items"][0]["text"]), "the list shows it as a secured message", json_encode($arrReply));
	$arrReply = forum($strURL, "message", $strSecured, "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["text"] === $strSealed) && ($arrReply["data"]["secured"] === true), "and hands the address list back unchanged", json_encode($arrReply));
	$arrReply = forum($strURL, "send", "", "", array("to" => $strUser, "secured" => true, "text" => "not <base64> at all"));
	check($arrReply["error"] !== "", "a secured message that is not an address list is refused", json_encode($arrReply));
	$arrReply = forum($strURL, "send", "", "", array("to" => $strUser, "secured" => true, "text" => str_repeat("A", 262145)));
	check($arrReply["error"] !== "", "and one over the secured size limit", json_encode($arrReply));
	$arrReply = forum($strURL, "edit", "", "", array("post" => $strPost2, "text" => "Not mine"));
	check($arrReply["error"] !== "", "Ned cannot edit Fay's post", json_encode($arrReply));
	$arrReply = forum($strURL, "deletepost", "", "", array("post" => $strPost2));
	check($arrReply["error"] !== "", "nor remove it", json_encode($arrReply));
	$arrReply = forum($strURL, "deletethread", "", "", array("thread" => $strThread));
	check($arrReply["error"] !== "", "nor remove her thread", json_encode($arrReply));
	$arrReply = forum($strURL, "deletemessage", "", "", array("guid" => $strMessage));
	check($arrReply["error"] === "", "Ned removes his copy of the message", json_encode($arrReply));
	$arrReply = forum($strURL, "messages", "in", "1", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["total"] === 0), "his inbox is empty", json_encode($arrReply));

	// ---- the keeper
	$arrReply = login($strURL, "julian", "Keeper123");
	check($arrReply["error"] === "", "the keeper logs in", json_encode($arrReply));
	$arrReply = command($strURL, "spaces", array(), array());
	check($arrReply["error"] === "", "the lockdown's command list does not bind a keeper", json_encode($arrReply));
	$arrReply = forum($strURL, "settings", "", "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["keeper"] === true), "settings says keeper", json_encode($arrReply));
	// how each member connected (5 Dec): kept at login, shown to keepers. This copy serves plain requests and its
	// members log in by password, so that is what the record must say
	$arrReply = forum($strURL, "members", "", "", array("offset" => 0, "limit" => 200));
	$arrConnected = array();
	foreach ($arrReply["data"]["items"] as $arrMember) { $arrConnected[$arrMember["username"]] = array(isset($arrMember["connectedby"]) ? $arrMember["connectedby"] : null, isset($arrMember["lastconnected"]) ? $arrMember["lastconnected"] : null); }
	check(($arrReply["error"] === "") && isset($arrConnected[$strUser]) && ($arrConnected[$strUser][0] === "No DH, password") && (preg_match('/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/', (string)$arrConnected[$strUser][1]) === 1), "the keeper is told how a member connected, and when", json_encode($arrConnected));
	check(isset($arrConnected["julian"]) && ($arrConnected["julian"][0] === "No DH, password"), "and how the keeper did", json_encode($arrConnected));
	$arrReply = forum($strURL, "members", "", "", array("offset" => 0, "limit" => 200, "order" => array(array("fieldname" => "LASTCONNECTED", "ascending" => false))));
	$arrTimes = array();
	foreach ($arrReply["data"]["items"] as $arrMember) { $arrTimes[] = $arrMember["lastconnected"]; }
	$arrSorted = $arrTimes;
	rsort($arrSorted);
	check(($arrReply["error"] === "") && ($arrTimes === $arrSorted), "the keeper's list sorts by Last connected", json_encode($arrTimes));
	$arrReply = forum($strURL, "reports", "", "", null);
	check(($arrReply["error"] === "") && (count($arrReply["data"]) === 1) && ($arrReply["data"][0]["post"] === $strPost2), "the keeper reads the report", json_encode($arrReply));
	$arrReply = forum($strURL, "lock", "", "", array("thread" => $strThread, "on" => true));
	check(($arrReply["error"] === "") && ($arrReply["data"]["locked"] === true), "the keeper locks the thread", json_encode($arrReply));
	$arrReply = forum($strURL, "pin", "", "", array("thread" => $strThread, "on" => true));
	check(($arrReply["error"] === "") && ($arrReply["data"]["pinned"] === true), "and pins it", json_encode($arrReply));
	$arrReply = forum($strURL, "deletepost", "", "", array("post" => $strPost2));
	check($arrReply["error"] === "", "the keeper removes a member's post", json_encode($arrReply));
	$arrReply = forum($strURL, "thread", $strThread, "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["items"][1]["deleted"] === true) && ($arrReply["data"]["items"][1]["excerpt"] === "(removed)") && (forum($strURL, "post", $strThread, "", array("post" => $strPost2))["data"]["text"] === "") && ($arrReply["data"]["thread"]["posts"] === 2), "the post stays as a removed marker, the count drops", json_encode($arrReply["data"]["thread"]));
	$arrReply = forum($strURL, "boardsave", "", "", array("boards" => array(array("code" => "general", "title" => "General", "about" => "Anything"), array("code" => "Help Desk!", "title" => "Help", "about" => "Ask away"))));
	check(($arrReply["error"] === "") && (count($arrReply["data"]) === 3) && ($arrReply["data"][1]["code"] === "helpdesk") && ($arrReply["data"][2]["code"] === "system"), "the keeper sets the boards, codes reduced; the System board stays, last", json_encode($arrReply));

	$arrReply = login($strURL, $strUser, "Password123");
	$arrReply = forum($strURL, "reply", "", "", array("thread" => $strThread, "text" => "One more"));
	check(($arrReply["error"] !== "") && (strpos($arrReply["error"], "locked") !== false), "a member cannot reply on the locked thread", json_encode($arrReply));
	$arrReply = forum($strURL, "boards", "", "", null);
	check(($arrReply["error"] === "") && ($arrReply["data"]["total"] === 3) && ($arrReply["data"]["items"][0]["threads"] === 1), "the boards show the thread count", json_encode($arrReply));
	$arrReply = forum($strURL, "boards", "", "", array("offset" => 1, "limit" => 1));
	check((count($arrReply["data"]["items"]) === 1) && ($arrReply["data"]["offset"] === 1) && ($arrReply["data"]["total"] === 3) && ($arrReply["data"]["items"][0]["code"] === "helpdesk"), "boards: a page at a time", json_encode($arrReply["data"]));
	$arrReply = forum($strURL, "boards", "", "", array("all" => true, "limit" => 1));
	check(count($arrReply["data"]["items"]) === 3, "boards: all of them for a keeper's edit (the whole list is written back)", json_encode($arrReply["data"]["total"]));
	$arrReply = forum($strURL, "contacts", "", "", array("offset" => 0, "limit" => 1));
	check(($arrReply["error"] === "") && ($arrReply["data"]["total"] === 1) && ($arrReply["data"]["items"][0]["username"] === $strUser2) && ($arrReply["data"]["items"][0]["contact"] === true), "contacts: a page at a time, each marked contact", json_encode($arrReply["data"]));
	$arrReply = forum($strURL, "deletethread", "", "", array("thread" => $strThread));
	check(($arrReply["error"] === "") && !file_exists($strDir . 'system/forum/posts/' . $strThread), "the author removes her thread, posts and all", json_encode($arrReply));
	$arrReply = forum($strURL, "nosuchop", "", "", null);
	check($arrReply["error"] !== "", "an operation the forum lacks is an error, not silence", json_encode($arrReply));

	echo "\n" . $g_intPassed . " passed, " . $g_intFailed . " failed\n";
	exit(($g_intFailed > 0) ? 1 : 0);
}

?>
