import * as THREE from 'three';

/**
 * Pure Web Audio API 3D Positional Spatial Audio Engine.
 * Synthesizes gentle ambient airflow sounds mounted directly on the 3D AC unit,
 * Ceiling Fan, and Floor Fan — plus crisp tactile click/beep cues on device switches.
 * Zero external MP3 files required; lazily initialized on user opt-in.
 */
export function createSpatialAudio({ camera, appliances }) {
  let listener = null;
  let initialized = false;
  let enabled = false;

  let acAudio = null;
  let ceilingFanAudio = null;
  let floorFanAudio = null;

  function createPinkNoiseBuffer(ctx, durationSec = 3) {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.035;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  function attachPositionalLoop(targetGroup, buffer, { filterType, freq, q = 0.8 }) {
    const sound = new THREE.PositionalAudio(listener);
    sound.setBuffer(buffer);
    sound.setLoop(true);
    sound.setRefDistance(1.2);
    sound.setRolloffFactor(1.4);
    sound.setVolume(0);

    const filter = listener.context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    sound.setFilter(filter);

    targetGroup.add(sound);
    sound.play();
    return sound;
  }

  function ensureInit() {
    if (initialized) return true;
    try {
      listener = new THREE.AudioListener();
      camera.add(listener);

      const ctx = listener.context;
      const noiseBuf = createPinkNoiseBuffer(ctx, 3);

      if (appliances?.interactiveGroups?.ac) {
        acAudio = attachPositionalLoop(appliances.interactiveGroups.ac, noiseBuf, {
          filterType: 'bandpass',
          freq: 620,
          q: 0.7,
        });
      }
      if (appliances?.interactiveGroups?.ceilingFan) {
        ceilingFanAudio = attachPositionalLoop(appliances.interactiveGroups.ceilingFan, noiseBuf, {
          filterType: 'lowpass',
          freq: 230,
          q: 0.9,
        });
      }
      if (appliances?.interactiveGroups?.floorFan) {
        floorFanAudio = attachPositionalLoop(appliances.interactiveGroups.floorFan, noiseBuf, {
          filterType: 'bandpass',
          freq: 380,
          q: 0.8,
        });
      }

      initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    if (enabled) {
      const ok = ensureInit();
      if (ok && listener?.context?.state === 'suspended') {
        listener.context.resume().catch(() => {});
      }
    } else if (initialized) {
      acAudio?.setVolume(0);
      ceilingFanAudio?.setVolume(0);
      floorFanAudio?.setVolume(0);
    }
  }

  function playEffect(kind) {
    if (!enabled || !initialized || !listener?.context) return;
    const ctx = listener.context;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'acOn') {
      // Crisp 2-tone AC remote chime
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950, now);
      osc.frequency.setValueAtTime(2480, now + 0.065);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (kind === 'acOff') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200, now);
      osc.frequency.setValueAtTime(1500, now + 0.07);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (kind === 'beep') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2150, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (kind === 'curtain' || kind === 'door') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'door' ? 140 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else {
      // Mechanical wall switch tactile click
      osc.type = 'square';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.028);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.start(now);
      osc.stop(now + 0.04);
    }
  }

  function update(state, dt) {
    if (!enabled || !initialized) return;
    const smooth = Math.min(1, dt * 4);

    if (acAudio) {
      const target = state.devices.ac.on ? 0.42 : 0;
      acAudio.setVolume(acAudio.getVolume() + (target - acAudio.getVolume()) * smooth);
    }
    if (ceilingFanAudio) {
      const target = state.devices.ceilingFan.on ? 0.14 + state.devices.ceilingFan.speed * 0.12 : 0;
      ceilingFanAudio.setVolume(
        ceilingFanAudio.getVolume() + (target - ceilingFanAudio.getVolume()) * smooth
      );
    }
    if (floorFanAudio) {
      const target = state.devices.floorFan.on ? 0.12 + state.devices.floorFan.speed * 0.11 : 0;
      floorFanAudio.setVolume(
        floorFanAudio.getVolume() + (target - floorFanAudio.getVolume()) * smooth
      );
    }
  }

  return {
    setEnabled,
    playEffect,
    update,
    isEnabled: () => enabled,
  };
}
