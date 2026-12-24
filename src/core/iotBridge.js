/**
 * Pure-browser Live IoT Bridge supporting both:
 * 1. Raw WebSocket JSON streams (ws:// or wss://)
 * 2. MQTT 3.1.1 over WebSocket Secure (wss://.../mqtt — e.g. HiveMQ, EMQX, Mosquitto)
 *
 * Zero Node.js polyfills required — works natively on static GitHub Pages!
 */

export const ESP32_SAMPLE_CODE = `// ESP32 + DHT22 → MQTT over WSS / WebSocket JSON Bridge
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHT.h>

#define DHTPIN 4
#define DHTTYPE DHT22

const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* mqtt_server = "broker.hivemq.com"; // Port 8883 (TLS) / Web: 8884 (WSS)
const char* topic = "studio-twin-304/sensors";

DHT dht(DHTPIN, DHTTYPE);
WiFiClientSecure espClient;
PubSubClient client(espClient);

void setup() {
  Serial.begin(115200);
  dht.begin();
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  espClient.setInsecure();
  client.setServer(mqtt_server, 8883);
}

void loop() {
  if (!client.connected()) client.connect("StudioTwin304-ESP32");
  client.loop();
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    char payload[96];
    snprintf(payload, sizeof(payload), "{\\"temperature\\":%.1f,\\"humidity\\":%.0f}", t, h);
    client.publish(topic, payload);
  }
  delay(2000);
}`;

/**
 * Parse and validate an incoming IoT JSON sensor payload.
 * Accepts flexible keys: { temperature | temp | t, humidity | rh | h }.
 *
 * @param {string | object} raw
 * @returns {{ valid: boolean, temperature?: number, humidity?: number, error?: string }}
 */
export function parseSensorPayload(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return { valid: false, error: 'รูปแบบ JSON ไม่ถูกต้อง' };
    }
  }

  if (!data || typeof data !== 'object') {
    return { valid: false, error: 'Payload ต้องเป็น JSON Object' };
  }

  const rawTemp = data.temperature ?? data.temp ?? data.t;
  const rawHumid = data.humidity ?? data.rh ?? data.h;

  const hasTemp = rawTemp !== undefined && rawTemp !== null;
  const hasHumid = rawHumid !== undefined && rawHumid !== null;

  if (!hasTemp && !hasHumid) {
    return { valid: false, error: 'ไม่พบคีย์ temperature/temp หรือ humidity/rh ใน JSON' };
  }

  const result = { valid: true };

  if (hasTemp) {
    const t = Number(rawTemp);
    if (!Number.isFinite(t) || t < -10 || t > 80) {
      return { valid: false, error: 'ค่าอุณหภูมิต้องเป็นตัวเลขระหว่าง -10 ถึง 80°C' };
    }
    result.temperature = Number(t.toFixed(1));
  }

  if (hasHumid) {
    const h = Number(rawHumid);
    if (!Number.isFinite(h) || h < 0 || h > 100) {
      return { valid: false, error: 'ค่าความชื้นต้องเป็นตัวเลขระหว่าง 0 ถึง 100%' };
    }
    result.humidity = Math.round(h);
  }

  return result;
}

// =========================================================================
// Minimal Pure-Browser MQTT 3.1.1 Packet Encoders & Decoders (QoS 0)
// =========================================================================

function encodeUtf8String(str) {
  const bytes = new TextEncoder().encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(length) {
  const bytes = [];
  let x = length;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    bytes.push(digit);
  } while (x > 0);
  return new Uint8Array(bytes);
}

export function buildMqttConnectPacket(clientId = 'studio-twin-web', keepAliveSec = 30) {
  const protocolName = encodeUtf8String('MQTT');
  const clientIdBytes = encodeUtf8String(clientId);
  const varHeader = new Uint8Array([
    ...protocolName,
    0x04, // MQTT 3.1.1
    0x02, // Clean Session
    (keepAliveSec >> 8) & 0xff,
    keepAliveSec & 0xff,
  ]);
  const remLen = encodeRemainingLength(varHeader.length + clientIdBytes.length);
  const packet = new Uint8Array(1 + remLen.length + varHeader.length + clientIdBytes.length);
  packet[0] = 0x10; // CONNECT
  packet.set(remLen, 1);
  packet.set(varHeader, 1 + remLen.length);
  packet.set(clientIdBytes, 1 + remLen.length + varHeader.length);
  return packet;
}

export function buildMqttSubscribePacket(topic, packetId = 1) {
  const topicBytes = encodeUtf8String(topic);
  const body = new Uint8Array(2 + topicBytes.length + 1);
  body[0] = (packetId >> 8) & 0xff;
  body[1] = packetId & 0xff;
  body.set(topicBytes, 2);
  body[2 + topicBytes.length] = 0x00; // QoS 0
  const remLen = encodeRemainingLength(body.length);
  const packet = new Uint8Array(1 + remLen.length + body.length);
  packet[0] = 0x82; // SUBSCRIBE
  packet.set(remLen, 1);
  packet.set(body, 1 + remLen.length);
  return packet;
}

export function decodeMqttPublishPacket(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 4) return null;
  const packetType = (bytes[0] >> 4) & 0x0f;
  if (packetType !== 3) return null; // Not a PUBLISH packet

  const qos = (bytes[0] >> 1) & 0x03;

  // Decode variable-byte Remaining Length
  let multiplier = 1;
  let remLength = 0;
  let idx = 1;
  let encodedByte = 0;
  do {
    if (idx >= bytes.length) return null;
    encodedByte = bytes[idx++];
    remLength += (encodedByte & 127) * multiplier;
    multiplier *= 128;
  } while ((encodedByte & 128) !== 0);

  const endIdx = Math.min(bytes.length, idx + remLength);
  if (idx + 2 > endIdx) return null;

  const topicLen = (bytes[idx] << 8) | bytes[idx + 1];
  idx += 2;
  if (idx + topicLen > endIdx) return null;

  const topic = new TextDecoder().decode(bytes.subarray(idx, idx + topicLen));
  idx += topicLen;
  if (qos > 0) idx += 2; // Skip Packet Identifier for QoS 1/2

  const payload = new TextDecoder().decode(bytes.subarray(idx, endIdx));
  return { topic, payload };
}

/**
 * Create a browser-native Live IoT Bridge controller.
 */
export function createIotBridge({ onSensorData, onStatusChange }) {
  let socket = null;
  let pingTimer = null;

  function cleanup() {
    if (pingTimer) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      try {
        socket.close();
      } catch {}
      socket = null;
    }
  }

  function connect({ protocol = 'mqtt', url, topic = 'studio-twin-304/sensors' }) {
    cleanup();
    if (!url || !/^wss?:\/\//i.test(url.trim())) {
      onStatusChange?.('error', 'URL ต้องขึ้นต้นด้วย wss:// หรือ ws://');
      return;
    }

    onStatusChange?.('connecting', null);

    try {
      socket =
        protocol === 'mqtt'
          ? new WebSocket(url.trim(), ['mqtt'])
          : new WebSocket(url.trim());

      if (protocol === 'mqtt') {
        socket.binaryType = 'arraybuffer';
      }

      socket.onopen = () => {
        if (protocol === 'mqtt') {
          const clientId = `twin304-${Math.random().toString(16).slice(2, 8)}`;
          socket.send(buildMqttConnectPacket(clientId, 30));
        } else {
          onStatusChange?.('connected', null);
        }
      };

      socket.onmessage = (event) => {
        if (protocol === 'mqtt' && event.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(event.data);
          const packetType = (bytes[0] >> 4) & 0x0f;
          // CONNACK (2) -> subscribe to topic and start keepalive PINGREQ
          if (packetType === 2) {
            socket.send(buildMqttSubscribePacket(topic.trim() || 'studio-twin-304/sensors', 1));
            onStatusChange?.('connected', null);
            pingTimer = window.setInterval(() => {
              if (socket?.readyState === WebSocket.OPEN) {
                socket.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
              }
            }, 25_000);
            return;
          }
          // PUBLISH (3)
          if (packetType === 3) {
            const msg = decodeMqttPublishPacket(bytes);
            if (msg) {
              const parsed = parseSensorPayload(msg.payload);
              if (parsed.valid) onSensorData?.(parsed, msg.payload);
            }
          }
        } else if (typeof event.data === 'string') {
          const parsed = parseSensorPayload(event.data);
          if (parsed.valid) onSensorData?.(parsed, event.data);
        }
      };

      socket.onerror = () => {
        onStatusChange?.('error', 'ไม่สามารถเชื่อมต่อ Broker/WebSocket ได้ (ตรวจสอบ URL หรือ CORS/HTTPS)');
      };

      socket.onclose = () => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        onStatusChange?.('disconnected', null);
      };
    } catch (err) {
      onStatusChange?.('error', err.message || 'เชื่อมต่อไม่สำเร็จ');
    }
  }

  function disconnect() {
    cleanup();
    onStatusChange?.('disconnected', null);
  }

  return {
    connect,
    disconnect,
    isConnected: () => Boolean(socket && socket.readyState === WebSocket.OPEN),
  };
}
