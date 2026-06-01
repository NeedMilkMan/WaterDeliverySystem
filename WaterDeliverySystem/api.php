<?php
// api.php - API Core Router Entry Point
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");
header("Content-Type: application/json; charset=UTF-8");

$host = 'localhost';
$db   = 'aquaflow_db';
$user = 'root';
$pass = '';
$dsn = "mysql:host=$host;dbname=$db;charset=utf8mb4";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
    
    // Load shared utilities
    require_once __DIR__ . '/php/utils.php';

    // --- System Engine Hook (Automated Subscription Processing) ---
    try {
        $stmt = $pdo->query("SELECT setting_value FROM system_settings WHERE setting_key = 'last_sub_process'");
        $lastProcess = $stmt->fetchColumn();
        $today = date('Y-m-d');
        
        if ($lastProcess !== $today) {
            processSubscriptions($pdo);
            $stmt = $pdo->prepare("UPDATE system_settings SET setting_value = ? WHERE setting_key = 'last_sub_process'");
            $stmt->execute([$today]);
        }
    } catch (Exception $e) {
        // Ignore to not break API
    }

} catch (\PDOException $e) {
    echo json_encode(['error' => 'Connection failed: ' . $e->getMessage()]);
    exit;
}

$action = $_GET['action'] ?? '';
$data = json_decode(file_get_contents('php://input'), true);

switch ($action) {
    // Auth Actions
    case 'getUserByEmail':
    case 'createUser':
    case 'getUsers':
    case 'updateUserRole':
    case 'updateUserLocation':
    case 'deleteUser':
        require_once __DIR__ . '/php/auth.php';
        handleAuth($action, $pdo, $data);
        break;

    // Reservation Actions
    case 'getReservations':
    case 'createReservation':
    case 'updateReservationStatus':
    case 'getTimeSlots':
    case 'checkSlotAvailability':
        require_once __DIR__ . '/php/reservations.php';
        handleReservations($action, $pdo, $data);
        break;

    // Driver Actions
    case 'getDrivers':
    case 'createDriver':
    case 'deleteDriver':
    case 'updateDriverStatus':
        require_once __DIR__ . '/php/drivers.php';
        handleDrivers($action, $pdo, $data);
        break;

    // Branch Actions
    case 'getBranches':
    case 'createBranch':
    case 'getNearestBranch':
        require_once __DIR__ . '/php/branches.php';
        handleBranches($action, $pdo, $data);
        break;

    // Promotion & Pricing Actions
    case 'getPricing':
    case 'previewOrderPrice':
    case 'getPromotions':
    case 'createPromotion':
    case 'applyPromotion':
        require_once __DIR__ . '/php/promotions.php';
        handlePromotions($action, $pdo, $data);
        break;

    // Notification & Feedback Actions
    case 'createNotification':
    case 'getNotifications':
    case 'markNotificationsRead':
    case 'createFeedback':
    case 'getFeedbacks':
        require_once __DIR__ . '/php/notifications.php';
        handleNotifications($action, $pdo, $data);
        break;

    // Inventory Actions
    case 'getInventory':
    case 'updateInventory':
    case 'deleteInventory':
        require_once __DIR__ . '/php/inventory.php';
        handleInventory($action, $pdo, $data);
        break;

    // Subscription Actions
    case 'createSubscription':
    case 'getSubscriptions':
    case 'toggleSubscription':
    case 'processSubscriptions':
        require_once __DIR__ . '/php/subscriptions.php';
        handleSubscriptions($action, $pdo, $data);
        break;

    default:
        echo json_encode(['error' => 'Invalid action']);
        break;
}
