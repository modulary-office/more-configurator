<?php
/**
 * Plugin Name: MODULARY Pricing
 * Description: Server-side price calculation for the 3D builder. Supplier prices, markup and pricing rules stay on the server; the browser only sends the chosen options and receives the final customer price.
 * Version: 1.0.0
 *
 * Install: copy this file to wp-content/mu-plugins/ (create the folder if needed),
 * and copy the pricing JSON files to wp-content/uploads/modulary-pricing/<productId>.json .
 * Those JSON files hold the "pricing" block that used to live inside each product file.
 */

if (!defined('ABSPATH')) exit;

add_action('rest_api_init', function () {
    register_rest_route('modulary/v1', '/price', array(
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => 'modulary_price_route',
    ));
});

/* allow the builder on both sites (and local dev) to call the endpoint cross-origin */
add_action('rest_api_init', function () {
    remove_filter('rest_pre_serve_request', 'rest_send_cors_headers');
    add_filter('rest_pre_serve_request', function ($served) {
        $allow = array('https://modulary.co.il', 'https://modularymore.co.il', 'http://localhost:8765');
        $origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
        if (in_array($origin, $allow, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: POST, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type');
        }
        return $served;
    });
}, 15);

function modulary_pricing_dir() {
    $u = wp_upload_dir();
    return trailingslashit($u['basedir']) . 'modulary-pricing/';
}

/** load the pricing block for a product id, cached per request */
function modulary_load_pricing($id) {
    static $cache = array();
    $id = preg_replace('/[^a-z0-9\-]/', '', (string) $id);   // only a slug, never a path
    if ($id === '') return null;
    if (isset($cache[$id])) return $cache[$id];
    $file = modulary_pricing_dir() . $id . '.json';
    $data = is_readable($file) ? json_decode(file_get_contents($file), true) : null;
    return $cache[$id] = (is_array($data) ? $data : null);
}

function modulary_num($v) { return is_numeric($v) ? 0 + $v : 0; }

function modulary_matches($when, $S) {
    if (empty($when)) return true;
    foreach ($when as $k => $v) {
        $sv = isset($S[$k]) ? $S[$k] : null;
        if (is_array($v)) { if (!in_array($sv, $v, false)) return false; }
        else if ($sv != $v) return false;
    }
    return true;
}

/** price for target size $t from list rows, interpolating dimension by dimension */
function modulary_table_price($rows, $dims, $t) {
    if (!count($rows)) return 0;
    $dist = function ($r) use ($dims, $t) {
        $s = 0; foreach ($dims as $d) $s += abs(modulary_num($r[$d] ?? 0) - $t[$d]) / max(1, $t[$d]); return $s;
    };
    usort($rows, function ($a, $b) use ($dist) { return $dist($a) <=> $dist($b); });
    $ref = $rows[0];
    $p = modulary_num($ref['price'] ?? 0); $cur = array();
    foreach ($dims as $d) $cur[$d] = modulary_num($ref[$d] ?? 0);
    foreach ($dims as $d) {
        if ($cur[$d] == $t[$d]) continue;
        $line = array_filter($rows, function ($r) use ($dims, $d, $cur) {
            foreach ($dims as $o) if ($o !== $d && modulary_num($r[$o] ?? 0) != $cur[$o]) return false;
            return true;
        });
        $map = array();
        foreach ($line as $r) $map[(string) modulary_num($r[$d] ?? 0)] = modulary_num($r['price'] ?? 0);
        $xs = array(); foreach ($map as $k => $v) $xs[] = array(0 + $k, $v);
        usort($xs, function ($a, $b) { return $a[0] <=> $b[0]; });
        $f = function ($x) use ($xs) {
            if (count($xs) < 2) return null;
            $i = -1; foreach ($xs as $k => $pair) { if ($pair[0] >= $x) { $i = $k; break; } }
            if ($i === -1) $i = count($xs) - 1; else if ($i === 0) $i = 1;
            list($x0, $y0) = $xs[$i - 1]; list($x1, $y1) = $xs[$i];
            return $y0 + ($y1 - $y0) * ($x - $x0) / ($x1 - $x0);
        };
        $a = $f($cur[$d]); $b = $f($t[$d]);
        if ($a && $b && $b > 0) $p = $p * $b / $a; else $p = $p * $t[$d] / max(1, $cur[$d]);
        $cur[$d] = $t[$d];
    }
    return $p;
}

function modulary_price_route(WP_REST_Request $req) {
    $body    = $req->get_json_params();
    $id      = isset($body['product']) ? $body['product'] : '';
    $S       = isset($body['S']) && is_array($body['S']) ? $body['S'] : array();
    $metrics = isset($body['metrics']) && is_array($body['metrics']) ? $body['metrics'] : array();
    $custom  = isset($body['custom']) && is_array($body['custom']) ? $body['custom'] : array();  // keys the client marked as a typed custom size

    $P = modulary_load_pricing($id);
    if (!$P || !isset($P['rules']) || !is_array($P['rules'])) {
        return new WP_REST_Response(array('total' => 0, 'lines' => array()), 200);
    }

    $cur = isset($P['currency']) ? $P['currency'] : '₪';
    $quoteNote = isset($P['quoteNote']) ? $P['quoteNote'] : 'הדגם הזה מתומחר אישית. לחצו על "בקשת הצעת מחיר" ונחזור אליכם.';

    if (!empty($P['customQuote']) && count($custom)) {
        return new WP_REST_Response(array('total' => 0, 'quote' => true, 'currency' => $cur), 200);
    }
    if (!empty($P['quoteWhen'])) {
        foreach ($P['quoteWhen'] as $w) if (modulary_matches($w, $S)) {
            return new WP_REST_Response(array('total' => 0, 'quote' => true, 'note' => $quoteNote, 'currency' => $cur), 200);
        }
    }

    $m = function ($k) use ($metrics, $S) {
        if (array_key_exists($k, $metrics)) return modulary_num($metrics[$k]);
        return isset($S[$k]) ? modulary_num($S[$k]) : 0;
    };

    $sub = 0; $fin = 0;
    foreach ($P['rules'] as $r) {
        if (!modulary_matches($r['when'] ?? null, $S)) continue;
        $a = 0; $type = $r['type'] ?? '';
        switch ($type) {
            case 'fixed':  $a = modulary_num($r['amount'] ?? 0); break;
            case 'unit':   $a = modulary_num($r['amount'] ?? 0) * $m($r['per'] ?? ''); break;
            case 'area':   $a = modulary_num($r['amount'] ?? 0) * $m('areaM2'); break;
            case 'length': $a = modulary_num($r['amount'] ?? 0) * $m('lengthM'); break;
            case 'option': {
                $v = isset($S[$r['key']]) ? $S[$r['key']] : null;
                $base = (isset($r['amounts']) && $v !== null && array_key_exists($v, $r['amounts']))
                    ? modulary_num($r['amounts'][$v]) : modulary_num($r['otherwise'] ?? 0);
                $a = $base * (isset($r['per']) ? $m($r['per']) : 1); break;
            }
            case 'percent': $a = $sub * modulary_num($r['percent'] ?? 0) / 100; break;
            case 'tiers': {
                $x = $m($r['by'] ?? ''); $list = $r['tiers'] ?? array(); $t = null;
                foreach ($list as $row) { if ($x <= modulary_num($row['upTo'] ?? 0)) { $t = $row; break; } }
                if (!$t && count($list)) $t = $list[count($list) - 1];
                if ($t) $a = array_key_exists('percent', $t) ? $sub * modulary_num($t['percent']) / 100
                    : modulary_num($t['amount'] ?? 0) * (isset($r['per']) ? $m($r['per']) : 1);
                break;
            }
            case 'qtyDiscount': {
                $x = $m($r['by'] ?? ''); $hit = null;
                foreach (($r['tiers'] ?? array()) as $t) if ($x >= modulary_num($t['from'] ?? 0)) {
                    if (!$hit || $t['from'] > $hit['from']) $hit = $t;
                }
                $a = $hit ? -$sub * modulary_num($hit['percent']) / 100 : 0; break;
            }
            case 'customSize': {
                $keys = isset($r['keys']) ? $r['keys'] : array($r['key'] ?? '');
                $hit = false; foreach ($keys as $k) if (in_array($k, $custom, true)) { $hit = true; break; }
                $a = $hit ? modulary_num($r['amount'] ?? 0) + $sub * modulary_num($r['percent'] ?? 0) / 100 : 0; break;
            }
            case 'table': {
                $dims = $r['dims'] ?? array('w');
                $rows = array_values(array_filter($r['rows'] ?? array(), function ($row) use ($S) { return modulary_matches($row['when'] ?? null, $S); }));
                $t = array();
                foreach ($dims as $d) {
                    $v = $m($d); $c = isset($r['clamp'][$d]) ? $r['clamp'][$d] : null;
                    if ($c) $v = max($c[0], min($c[1], $v));
                    $t[$d] = $v;
                }
                $a = modulary_table_price($rows, $dims, $t); break;
            }
        }
        if ($a && !empty($r['final'])) $fin += $a;
        else if ($a) $sub += $a;
    }

    $total = $sub * (1 + modulary_num($P['markup'] ?? 0) / 100) * (1 + modulary_num($P['vat'] ?? 0) / 100) + $fin;
    $step = modulary_num($P['roundTo'] ?? 0) ?: 1;
    $total = max(0, round($total / $step) * $step);

    // the browser never receives the supplier subtotal, markup or supplier name — only the final customer price
    return new WP_REST_Response(array('total' => $total, 'currency' => $cur), 200);
}
