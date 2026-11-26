<?php
// One-off database export of the old Mediaelx site (GitHub Action "Mediaelx backup").
// Uploaded under a random name, called once with a random token, then deleted by the Action.
// The database login is sent with the request (POST), never stored in this file.
@set_time_limit(0);
@ini_set('memory_limit', '512M');
if (!hash_equals('__TOKEN__', (string)($_POST['t'] ?? ''))) { http_response_code(404); exit; }
$db = new mysqli($_POST['h'] ?? 'localhost', $_POST['u'] ?? '', $_POST['p'] ?? '', $_POST['d'] ?? '');
if ($db->connect_errno) { http_response_code(500); echo 'connect failed: ' . $db->connect_error; exit; }
$db->set_charset('utf8mb4');
header('Content-Type: application/gzip');
$out = gzopen('php://output', 'wb6');
gzwrite($out, "-- Gold Estates / Mediaelx database export " . date('c') . "\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n\n");
$tables = $db->query('SHOW FULL TABLES');
while ($t = $tables->fetch_row()) {
  $name = $t[0];
  if (($t[1] ?? '') === 'VIEW') {
    $c = $db->query("SHOW CREATE VIEW `$name`")->fetch_row();
    gzwrite($out, "DROP VIEW IF EXISTS `$name`;\n" . $c[1] . ";\n\n");
    continue;
  }
  $c = $db->query("SHOW CREATE TABLE `$name`")->fetch_row();
  gzwrite($out, "DROP TABLE IF EXISTS `$name`;\n" . $c[1] . ";\n\n");
  $res = $db->query("SELECT * FROM `$name`", MYSQLI_USE_RESULT);
  $batch = [];
  while ($row = $res->fetch_row()) {
    $vals = array_map(function ($v) use ($db) { return $v === null ? 'NULL' : "'" . $db->real_escape_string($v) . "'"; }, $row);
    $batch[] = '(' . implode(',', $vals) . ')';
    if (count($batch) >= 200) { gzwrite($out, "INSERT INTO `$name` VALUES\n" . implode(",\n", $batch) . ";\n"); $batch = []; }
  }
  if ($batch) gzwrite($out, "INSERT INTO `$name` VALUES\n" . implode(",\n", $batch) . ";\n");
  $res->free();
  gzwrite($out, "\n");
}
gzwrite($out, "SET FOREIGN_KEY_CHECKS=1;\n-- end\n");
gzclose($out);
