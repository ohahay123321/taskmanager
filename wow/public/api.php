<?php
header("Content-Type: application/json");
session_start();

// Enable error reporting for debugging
ini_set('display_errors', 1);
error_reporting(E_ALL);

// Connect to MySQL with root (no password)
$db = new mysqli("localhost", "root", "", "taskmaster");

// Check connection
if ($db->connect_error) {
    echo json_encode(["ok"=>false, "message"=>"Database connection failed: ".$db->connect_error]);
    exit;
}

function post($key) {
    // Accept POST, JSON body, or fallback to null
    return $_POST[$key] ?? json_decode(file_get_contents('php://input'), true)[$key] ?? null;
}

// REGISTER
if ($_GET['action'] == 'register') {
    $username = post('username');
    $password = password_hash(post('password'), PASSWORD_DEFAULT);
    $stmt = $db->prepare("INSERT INTO users (username, password) VALUES (?, ?)");
    $stmt->bind_param("ss", $username, $password);
    if ($stmt->execute()) echo json_encode(["ok"=>true]);
    else echo json_encode(["ok"=>false, "message"=>"User exists or error"]);
    exit;
}

// LOGIN
if ($_GET['action'] == 'login') {
    $username = post('username');
    $password = post('password');
    $stmt = $db->prepare("SELECT * FROM users WHERE username=?");
    $stmt->bind_param("s", $username); $stmt->execute();
    $result = $stmt->get_result()->fetch_assoc();
    if ($result && password_verify($password, $result['password'])) {
        $_SESSION['user_id'] = $result['id'];
        echo json_encode(["ok"=>true]);
    } else echo json_encode(["ok"=>false, "message"=>"Invalid login"]);
    exit;
}

// LOGOUT
if ($_GET['action'] == 'logout') {
    session_destroy();
    echo json_encode(["ok"=>true]);
    exit;
}

// GET SUBJECTS + TASKS
if ($_GET['action'] == 'get_subjects') {
    if (!isset($_SESSION['user_id'])) { echo json_encode([]); exit; }
    $user_id = $_SESSION['user_id'];
    $subjects = [];
    $q = $db->query("SELECT * FROM subjects WHERE user_id=$user_id");
    while ($row = $q->fetch_assoc()) {
        $row['tasks'] = [];
        $sid = $row['id'];
        $qt = $db->query("SELECT * FROM tasks WHERE subject_id=$sid");
        while ($task = $qt->fetch_assoc()) $row['tasks'][] = $task;
        $subjects[] = $row;
    }
    echo json_encode($subjects);
    exit;
}

// ADD SUBJECT
if ($_GET['action'] == 'add_subject') {
    if (!isset($_SESSION['user_id'])) { echo json_encode(["ok"=>false]); exit; }
    $title = post('title');
    $user_id = $_SESSION['user_id'];
    $stmt = $db->prepare("INSERT INTO subjects (user_id, title) VALUES (?, ?)");
    $stmt->bind_param("is", $user_id, $title);
    if ($stmt->execute())
        echo json_encode(["ok"=>true, "id"=>$db->insert_id, "title"=>$title]);
    else
        echo json_encode(["ok"=>false]);
    exit;
}

// UPDATE SUBJECT
if ($_GET['action'] == 'update_subject') {
    $id = post('id');
    $title = post('title');
    $stmt = $db->prepare("UPDATE subjects SET title=? WHERE id=?");
    $stmt->bind_param("si", $title, $id);
    $stmt->execute();
    echo json_encode(["ok"=>true]);
    exit;
}

// DELETE SUBJECT
if ($_GET['action'] == 'delete_subject') {
    $id = post('id');
    $stmt = $db->prepare("DELETE FROM subjects WHERE id=?");
    $stmt->bind_param("i", $id);
    $stmt->execute();
    echo json_encode(["ok"=>true]);
    exit;
}

// ADD TASK
if ($_GET['action'] == 'add_task') {
    $subject_id = post('subject_id');
    $content = post('content');
    $stmt = $db->prepare("INSERT INTO tasks (subject_id, content) VALUES (?, ?)");
    $stmt->bind_param("is", $subject_id, $content);
    if ($stmt->execute())
        echo json_encode(["ok"=>true, "id"=>$db->insert_id, "content"=>$content]);
    else
        echo json_encode(["ok"=>false]);
    exit;
}

// UPDATE TASK
if ($_GET['action'] == 'update_task') {
    $id = post('id');
    $content = post('content');
    $completed = post('completed') ? 1 : 0;
    $stmt = $db->prepare("UPDATE tasks SET content=?, completed=? WHERE id=?");
    $stmt->bind_param("sii", $content, $completed, $id);
    $stmt->execute();
    echo json_encode(["ok"=>true]);
    exit;
}

// DELETE TASK
if ($_GET['action'] == 'delete_task') {
    $id = post('id');
    $stmt = $db->prepare("DELETE FROM tasks WHERE id=?");
    $stmt->bind_param("i", $id);
    $stmt->execute();
    echo json_encode(["ok"=>true]);
    exit;
}

echo json_encode(["ok"=>false, "message"=>"Unknown action"]);
?>