<?php
/**
 * Aegis Dawn // Campaign OS — Spoiler-Free Discord Webhook Notifier
 *
 * Allows the Referee to send in-universe dispatches (e.g. new Patron Contract,
 * Jump Clock alert, or Session 0 ready ping) to the crew's Discord channel
 * without exposing webhook requests to CORS issues.
 */

@ini_set('display_errors', '0');
if (function_exists('header_remove')) {
    @header_remove('X-Powered-By');
}

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');
header('Vary: Origin');

function respondDiscordJson(int $statusCode, array $payload): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function isAllowedDiscordOrigin(string $origin): bool
{
    $allowedExact = [
        'https://jacobdavis.tech',
        'https://www.jacobdavis.tech',
    ];
    if (in_array($origin, $allowedExact, true)) {
        return true;
    }

    if (preg_match('/^http:\/\/(?:localhost|127\.0\.0\.1)(?::(\d{1,5}))?\z/', $origin, $matches) === 1) {
        if (!isset($matches[1]) || $matches[1] === '') {
            return true;
        }
        if ($matches[1][0] === '0') {
            return false;
        }
        $port = (int) $matches[1];
        return $port >= 1 && $port <= 65535;
    }

    return false;
}

function gcStaleRateFiles(string $dir, int $maxAgeSeconds = 3600): void
{
    if (@mt_rand(1, 200) !== 1 || !is_dir($dir) || is_link($dir)) {
        return;
    }
    $cutoff = time() - $maxAgeSeconds;
    $entries = @scandir($dir);
    if (!is_array($entries)) {
        return;
    }
    foreach ($entries as $entry) {
        if ($entry === '.' || $entry === '..' || !str_ends_with($entry, '.json')) {
            continue;
        }
        $path = $dir . '/' . $entry;
        if (is_file($path) && !is_link($path)) {
            $mtime = @filemtime($path);
            if ($mtime !== false && $mtime < $cutoff) {
                @unlink($path);
            }
        }
    }
}

$rawOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
$origin = is_string($rawOrigin) ? trim($rawOrigin) : '';

if ($origin === '') {
    header('Access-Control-Allow-Origin: https://jacobdavis.tech');
} elseif (isAllowedDiscordOrigin($origin)) {
    header("Access-Control-Allow-Origin: {$origin}");
} else {
    respondDiscordJson(403, ['error' => 'Origin not permitted.']);
}

header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Referee-Token');
header('Access-Control-Max-Age: 86400');

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($requestMethod === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if ($requestMethod !== 'POST') {
    respondDiscordJson(405, ['error' => 'Method not allowed. Please use POST.']);
}

// Require strict Origin on state-changing POST to prevent cross-site browser relay abuse
if ($origin === '' || !isAllowedDiscordOrigin($origin)) {
    respondDiscordJson(403, ['error' => 'Valid authorized Origin header required.']);
}

$contentType = $_SERVER['CONTENT_TYPE'] ?? ($_SERVER['HTTP_CONTENT_TYPE'] ?? '');
if (!is_string($contentType) || stripos($contentType, 'application/json') !== 0) {
    respondDiscordJson(415, ['error' => 'Content-Type must be application/json.']);
}

// Atomic flock()-protected IP Rate Limiter (Max 5 requests per 600s per REMOTE_ADDR)
$rawIp = $_SERVER['REMOTE_ADDR'] ?? '';
$validatedIp = is_string($rawIp) ? filter_var(trim($rawIp), FILTER_VALIDATE_IP) : false;
$rateKey = $validatedIp !== false ? $validatedIp : 'unknown';

$rateDir = rtrim(sys_get_temp_dir(), '/\\') . '/jd_portfolio_rl_' . substr(hash('sha256', __DIR__), 0, 12);
if (!file_exists($rateDir) && !is_link($rateDir)) {
    @mkdir($rateDir, 0700, true);
}

$canUseRateDir = is_dir($rateDir) && !is_link($rateDir);
if ($canUseRateDir && function_exists('getmyuid') && @fileowner($rateDir) !== getmyuid()) {
    $canUseRateDir = false;
}

if ($canUseRateDir) {
    @chmod($rateDir, 0700);
    gcStaleRateFiles($rateDir, 3600);
    $rateLimitFile = $rateDir . '/discord_' . hash('sha256', 'discord:' . $rateKey) . '.json';
    if (!is_link($rateLimitFile)) {
        $fp = @fopen($rateLimitFile, 'c+');
        if ($fp !== false) {
            @chmod($rateLimitFile, 0600);
            if (flock($fp, LOCK_EX)) {
                clearstatcache(true, $rateLimitFile);
                rewind($fp);
                $rawRate = stream_get_contents($fp);
                $parsedRate = (is_string($rawRate) && $rawRate !== '') ? json_decode($rawRate, true) : null;

                $now = time();
                $windowSeconds = 600;
                $maxRequests = 5;
                $rateState = ['count' => 0, 'reset' => $now + $windowSeconds];

                if (
                    is_array($parsedRate)
                    && isset($parsedRate['reset'], $parsedRate['count'])
                    && is_int($parsedRate['reset'])
                    && is_int($parsedRate['count'])
                    && $parsedRate['reset'] > $now
                ) {
                    $rateState = $parsedRate;
                }

                if ($rateState['count'] >= $maxRequests) {
                    $retryAfter = max(1, $rateState['reset'] - $now);
                    flock($fp, LOCK_UN);
                    fclose($fp);
                    header("Retry-After: {$retryAfter}");
                    respondDiscordJson(429, ['error' => 'Rate limit exceeded. Please wait before sending another dispatch.']);
                }

                $rateState['count']++;
                ftruncate($fp, 0);
                rewind($fp);
                fwrite($fp, json_encode($rateState));
                fflush($fp);
                flock($fp, LOCK_UN);
            }
            fclose($fp);
        }
    }
}

$maxBodyBytes = 8192;
$rawInput = file_get_contents('php://input', false, null, 0, $maxBodyBytes + 1);
if ($rawInput === false || strlen($rawInput) > $maxBodyBytes || trim($rawInput) === '' || !mb_check_encoding($rawInput, 'UTF-8')) {
    respondDiscordJson(400, ['error' => 'Invalid, non-UTF-8, or oversized JSON payload.']);
}

$body = json_decode($rawInput, true, 8);
if (!is_array($body)) {
    respondDiscordJson(400, ['error' => 'Invalid JSON payload.']);
}

$cleanField = static function ($val, int $maxLen): string {
    if (!is_string($val) || !mb_check_encoding($val, 'UTF-8')) {
        return '';
    }
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $val);
    if ($s === null) {
        return '';
    }
    return mb_substr(trim($s), 0, $maxLen, 'UTF-8');
};

$title = $cleanField($body['title'] ?? '', 120);
if ($title === '') {
    $title = 'AEGIS DAWN // TRANSMISSION';
}

$message = $cleanField($body['message'] ?? '', 900);
if ($message === '') {
    respondDiscordJson(400, ['error' => 'Message is required.']);
}

$imperialDate = $cleanField($body['imperialDate'] ?? '', 32);
if ($imperialDate === '' || preg_match('/^[A-Za-z0-9._\s:-]{1,32}\z/', $imperialDate) !== 1) {
    $imperialDate = '1105-042';
}

$rawCampaignUrl = $cleanField($body['campaignUrl'] ?? '', 240);
$allowedCampaignUrls = [
    'https://jacobdavis.tech/aegis/',
    'https://jacobdavis.tech/aegis',
    'https://jacobdavis.tech/commlink/',
    'https://jacobdavis.tech/commlink',
];
$campaignUrl = in_array($rawCampaignUrl, $allowedCampaignUrls, true)
    ? (str_ends_with($rawCampaignUrl, '/') ? $rawCampaignUrl : $rawCampaignUrl . '/')
    : 'https://jacobdavis.tech/aegis/';

if (!defined('ALLOWED_ACCESS')) {
    define('ALLOWED_ACCESS', true);
}
$serverWebhookUrl = '';
$expectedRefereeToken = '';
$configPath = __DIR__ . '/config.php';
if (is_file($configPath) && is_readable($configPath)) {
    $cfg = @require $configPath;
    if (is_array($cfg)) {
        if (!empty($cfg['discord_webhook_url']) && is_string($cfg['discord_webhook_url'])) {
            $serverWebhookUrl = trim($cfg['discord_webhook_url']);
        }
        if (!empty($cfg['referee_dispatch_token']) && is_string($cfg['referee_dispatch_token'])) {
            $expectedRefereeToken = trim($cfg['referee_dispatch_token']);
        }
    }
}

// Optional referee dispatch token guard if configured in api/config.php
if ($expectedRefereeToken !== '') {
    $suppliedToken = '';
    if (isset($_SERVER['HTTP_X_REFEREE_TOKEN']) && is_string($_SERVER['HTTP_X_REFEREE_TOKEN'])) {
        $suppliedToken = trim($_SERVER['HTTP_X_REFEREE_TOKEN']);
    } elseif (isset($body['dispatchToken']) && is_string($body['dispatchToken'])) {
        $suppliedToken = trim($body['dispatchToken']);
    }
    if ($suppliedToken === '' || !hash_equals($expectedRefereeToken, $suppliedToken)) {
        respondDiscordJson(403, ['error' => 'Valid Referee dispatch token required.']);
    }
}

// Never allow open relay to arbitrary third-party webhooks when server webhook is configured
$webhookUrl = '';
if ($serverWebhookUrl !== '') {
    $webhookUrl = $serverWebhookUrl;
} elseif (isset($body['webhookUrl']) && is_string($body['webhookUrl'])) {
    $webhookUrl = trim($body['webhookUrl']);
}

// Strict SSRF guard: ONLY genuine Discord webhook URLs permitted
if (preg_match('/^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d{15,22}\/[A-Za-z0-9_-]{30,120}\z/', $webhookUrl) !== 1) {
    respondDiscordJson(400, ['error' => 'Valid Discord webhook URL required (set in Referee Drawer or api/config.php).']);
}

$discordPayload = [
    'username' => 'A.R.I.A. // SS AEGIS DAWN',
    'allowed_mentions' => ['parse' => []],
    'embeds' => [[
        'title' => "📡 [{$imperialDate}] {$title}",
        'description' => $message . "\n\n**Open Terminal:** {$campaignUrl}",
        'color' => 3407718, // Phosphor green #33FF66
        'footer' => ['text' => 'SS Aegis Dawn / Lucky Break — Spoiler-Free Comms Relay'],
    ]],
];

$ch = curl_init($webhookUrl);
if ($ch === false) {
    respondDiscordJson(500, ['error' => 'Failed to initialize HTTP relay.']);
}
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($discordPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
curl_setopt($ch, CURLOPT_TIMEOUT, 10);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);
if (defined('CURLPROTO_HTTPS')) {
    curl_setopt($ch, CURLOPT_PROTOCOLS, CURLPROTO_HTTPS);
}

$resp = curl_exec($ch);
$code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
$err = curl_error($ch);
curl_close($ch);

if ($err !== '' || $code < 200 || $code >= 300) {
    respondDiscordJson(502, ['error' => 'Discord webhook rejected dispatch.', 'status' => $code]);
}

respondDiscordJson(200, ['ok' => true, 'dispatched' => true]);
