// dots that pretend to think. fake math, looks sick, computes jack shit.

const LAYERS = [2, 4, 4, 1]; // dumb little net
const LAYER_GAP = 5;
const NODE_GAP = 2.6;

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05060d, 0.045);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 1.5, 16);

const GLOW = new THREE.Color(0x4dd2ff);
const HOT = new THREE.Color(0xff4d8d);
const DIM = new THREE.Color(0x5566aa);

// neurons
const neurons = [];
const nodeGeo = new THREE.SphereGeometry(0.28, 20, 20);

LAYERS.forEach((count, layer) => {
  const x = (layer - (LAYERS.length - 1) / 2) * LAYER_GAP;
  for (let i = 0; i < count; i++) {
    const y = (i - (count - 1) / 2) * NODE_GAP;
    const mat = new THREE.MeshBasicMaterial({ color: DIM.clone() });
    const mesh = new THREE.Mesh(nodeGeo, mat);
    mesh.position.set(x, y, 0);
    scene.add(mesh);

    // glow ball so the dots dont look dead
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.0 })
    );
    mesh.add(halo);

    neurons.push({ mesh, halo, mat, layer, idx: i, charge: 0 });
  }
});

// wire every bastard to the next layer
const connections = [];
function nodesIn(layer) { return neurons.filter(n => n.layer === layer); }

for (let l = 0; l < LAYERS.length - 1; l++) {
  nodesIn(l).forEach(from => {
    nodesIn(l + 1).forEach(to => {
      const geo = new THREE.BufferGeometry().setFromPoints([from.mesh.position, to.mesh.position]);
      const mat = new THREE.LineBasicMaterial({ color: DIM.clone(), transparent: true, opacity: 0.4 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      connections.push({ from, to, line, mat, fireAt: -1 });
    });
  });
}

// little balls that ride the wires
const pulses = [];
const pulseGeo = new THREE.SphereGeometry(0.12, 8, 8);

function spawnPulse(conn, delay) {
  const mesh = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: HOT }));
  mesh.visible = false;
  scene.add(mesh);
  pulses.push({ conn, t: -delay, mesh });
}

// kick layer 0 then let it cascade forward
let pulseCount = 0;
let signalSpeed = 900;

function fireSignal() {
  const now = performance.now();
  nodesIn(0).forEach(n => { n.charge = 1; });
  connections.forEach(c => {
    const hopDelay = (c.from.layer) * signalSpeed;
    c.fireAt = now + hopDelay;
    spawnPulse(c, hopDelay / 1000);
  });
  pulseCount++;
  document.getElementById('count').textContent = pulseCount;
}

// drag + scroll by hand, no orbitcontrols nonsense
let spinning = true;
let yaw = 0, pitch = 0.1, dist = 16;
let dragging = false, px = 0, py = 0;

canvas.addEventListener('pointerdown', e => { dragging = true; px = e.clientX; py = e.clientY; });
window.addEventListener('pointerup', () => dragging = false);
window.addEventListener('pointermove', e => {
  if (!dragging) return;
  yaw += (e.clientX - px) * 0.005;
  pitch += (e.clientY - py) * 0.005;
  pitch = Math.max(-1.2, Math.min(1.2, pitch));
  px = e.clientX; py = e.clientY;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  dist = Math.max(7, Math.min(34, dist + e.deltaY * 0.01));
}, { passive: false });

// buttons n stuff
document.getElementById('fire').addEventListener('click', fireSignal);
document.getElementById('speed').addEventListener('input', e => { signalSpeed = +e.target.value; });
document.getElementById('spin').addEventListener('click', e => {
  spinning = !spinning;
  e.target.dataset.on = spinning;
  e.target.textContent = spinning ? 'on' : 'off';
});

// the render loop, runs forever
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();

  if (spinning && !dragging) yaw += 0.0016;

  camera.position.x = Math.sin(yaw) * Math.cos(pitch) * dist;
  camera.position.y = Math.sin(pitch) * dist + 1.5;
  camera.position.z = Math.cos(yaw) * Math.cos(pitch) * dist;
  camera.lookAt(0, 0, 0);

  // fade the charge out so the glow chills
  neurons.forEach(n => {
    n.charge *= 0.96;
    const c = DIM.clone().lerp(GLOW, Math.min(1, n.charge * 1.4));
    n.mat.color.copy(c);
    n.halo.material.opacity = n.charge * 0.5;
    const s = 1 + n.charge * 0.6;
    n.mesh.scale.setScalar(s);
  });

  connections.forEach(c => {
    if (c.fireAt > 0 && now >= c.fireAt) {
      c.from.charge = 1;
    }
    c.mat.color.lerp(DIM, 0.05);
    c.mat.opacity = 0.4;
  });

  // drag the pulses along and dump charge when they arrive
  for (let i = pulses.length - 1; i >= 0; i--) {
    const p = pulses[i];
    p.t += 0.016 * (signalSpeed > 0 ? (1000 / signalSpeed) * 1.1 : 1);
    if (p.t < 0) { p.mesh.visible = false; continue; }
    if (p.t > 1) {
      p.conn.to.charge = 1;
      p.conn.mat.color.copy(HOT);
      scene.remove(p.mesh);
      pulses.splice(i, 1);
      continue;
    }
    p.mesh.visible = true;
    p.mesh.position.lerpVectors(p.conn.from.mesh.position, p.conn.to.mesh.position, p.t);
    p.conn.mat.color.copy(GLOW);
  }

  renderer.render(scene, camera);
}
animate();

// dont look like ass when you resize the window
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// auto fire so the page isnt dead on arrival
fireSignal();
setInterval(fireSignal, 4200);
