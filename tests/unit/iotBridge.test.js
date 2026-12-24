import { describe, expect, it } from 'vitest';
import {
  buildMqttConnectPacket,
  buildMqttSubscribePacket,
  decodeMqttPublishPacket,
  parseSensorPayload,
} from '../../src/core/iotBridge.js';

describe('iotBridge', () => {
  it('parses standard and shorthand JSON sensor payloads cleanly', () => {
    expect(parseSensorPayload('{"temperature": 31.46, "humidity": 62.3}')).toEqual({
      valid: true,
      temperature: 31.5,
      humidity: 62,
    });

    expect(parseSensorPayload({ temp: 25.2, rh: 55 })).toEqual({
      valid: true,
      temperature: 25.2,
      humidity: 55,
    });
  });

  it('rejects malformed JSON and out-of-range values', () => {
    expect(parseSensorPayload('{bad json').valid).toBe(false);
    expect(parseSensorPayload('{}').valid).toBe(false);
    expect(parseSensorPayload('{"temperature": 120}').valid).toBe(false);
    expect(parseSensorPayload('{"humidity": -5}').valid).toBe(false);
  });

  it('builds valid MQTT 3.1.1 CONNECT and SUBSCRIBE packets', () => {
    const conn = buildMqttConnectPacket('twin-test', 30);
    expect(conn[0]).toBe(0x10); // CONNECT
    expect(new TextDecoder().decode(conn)).toContain('MQTT');
    expect(new TextDecoder().decode(conn)).toContain('twin-test');

    const sub = buildMqttSubscribePacket('studio-twin-304/sensors', 1);
    expect(sub[0]).toBe(0x82); // SUBSCRIBE
    expect(new TextDecoder().decode(sub)).toContain('studio-twin-304/sensors');
  });

  it('decodes MQTT 3.1.1 QoS 0 PUBLISH packets accurately', () => {
    const topic = 'studio-twin-304/sensors';
    const payload = '{"temperature":30.5,"humidity":60}';
    const enc = new TextEncoder();
    const tBytes = enc.encode(topic);
    const pBytes = enc.encode(payload);
    const remLen = 2 + tBytes.length + pBytes.length;

    const packet = new Uint8Array(2 + remLen);
    packet[0] = 0x30; // PUBLISH QoS 0
    packet[1] = remLen;
    packet[2] = (tBytes.length >> 8) & 0xff;
    packet[3] = tBytes.length & 0xff;
    packet.set(tBytes, 4);
    packet.set(pBytes, 4 + tBytes.length);

    const decoded = decodeMqttPublishPacket(packet);
    expect(decoded).toEqual({ topic, payload });
  });
});
