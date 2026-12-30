import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('public/models/eco');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MODELS = [
  {
    file: 'ant_cartoon.glb',
    code: `
units("m")
abdomen = sphere(0.036, segs=20, at=(0.0, -0.056, 0.044)) | scale(0.95, 1.35, 0.92)
  | smooth(angle=45) | mat("ant_body", color=(0.24, 0.14, 0.1), roughness=0.38)
thorax = sphere(0.024, segs=18, at=(0.0, 0.0, 0.042)) | scale(0.9, 1.15, 0.9)
  | smooth(angle=45) | mat("ant_thorax", color=(0.28, 0.16, 0.12), roughness=0.38)
head = sphere(0.028, segs=20, at=(0.0, 0.046, 0.048))
  | smooth(angle=45) | mat("ant_head", color=(0.26, 0.15, 0.11), roughness=0.35)
eye_l = sphere(0.008, segs=12, at=(-0.017, 0.064, 0.058))
  | smooth(angle=45) | mat("ant_eyel", color=(0.08, 0.08, 0.1), roughness=0.12)
eye_r = sphere(0.008, segs=12, at=(0.017, 0.064, 0.058))
  | smooth(angle=45) | mat("ant_eyer", color=(0.08, 0.08, 0.1), roughness=0.12)
ant_l = cyl(0.003, 0.038, segs=10, at=(-0.016, 0.078, 0.072)) | rot(45, -24, 0)
  | smooth(angle=45) | mat("ant_feel1", color=(0.22, 0.12, 0.09), roughness=0.4)
ant_r = cyl(0.003, 0.038, segs=10, at=(0.016, 0.078, 0.072)) | rot(45, 24, 0)
  | smooth(angle=45) | mat("ant_feel2", color=(0.22, 0.12, 0.09), roughness=0.4)
legs_l = [cyl(0.004, 0.052, segs=10, at=(-0.034, -0.02 + i * 0.022, 0.024)) | rot(0, 52, 0) for i in range(3)]
  | smooth(angle=45) | mat("ant_legsl", color=(0.2, 0.11, 0.08), roughness=0.45)
legs_r = [cyl(0.004, 0.052, segs=10, at=(0.034, -0.02 + i * 0.022, 0.024)) | rot(0, -52, 0) for i in range(3)]
  | smooth(angle=45) | mat("ant_legsr", color=(0.2, 0.11, 0.08), roughness=0.45)
`
  },
  {
    file: 'sparrow_cartoon.glb',
    code: `
units("m")
body = sphere(0.054, segs=22, at=(0.0, 0.0, 0.068)) | scale(0.88, 1.25, 0.92)
  | smooth(angle=45) | mat("sparrow_brown", color=(0.58, 0.4, 0.25), roughness=0.55)
belly = sphere(0.044, segs=18, at=(0.0, 0.012, 0.052)) | scale(0.84, 1.05, 0.78)
  | smooth(angle=45) | mat("sparrow_cream", color=(0.94, 0.9, 0.82), roughness=0.55)
head = sphere(0.038, segs=22, at=(0.0, 0.056, 0.108))
  | smooth(angle=45) | mat("sparrow_head", color=(0.54, 0.36, 0.22), roughness=0.5)
beak = cone(0.011, 0.002, 0.028, segs=14) | rot(-90, 0, 0) | move(0.0, 0.095, 0.104)
  | smooth(angle=45) | mat("sparrow_beak", color=(0.96, 0.74, 0.18), roughness=0.35)
eye_l = sphere(0.007, segs=12, at=(-0.022, 0.078, 0.118))
  | smooth(angle=45) | mat("sp_eyel", color=(0.08, 0.08, 0.1), roughness=0.1)
eye_r = sphere(0.007, segs=12, at=(0.022, 0.078, 0.118))
  | smooth(angle=45) | mat("sp_eyer", color=(0.08, 0.08, 0.1), roughness=0.1)
wing_l = sphere(0.034, segs=16, at=(-0.048, -0.005, 0.072)) | scale(0.35, 1.25, 0.75)
  | smooth(angle=45) | mat("sp_wingl", color=(0.45, 0.3, 0.18), roughness=0.55)
wing_r = sphere(0.034, segs=16, at=(0.048, -0.005, 0.072)) | scale(0.35, 1.25, 0.75)
  | smooth(angle=45) | mat("sp_wingr", color=(0.45, 0.3, 0.18), roughness=0.55)
tail = box(0.034, 0.056, 0.008, at=(0.0, -0.076, 0.082)) | rot(26, 0, 0)
  | smooth(angle=45) | mat("sp_tail", color=(0.42, 0.28, 0.16), roughness=0.55)
leg_l = cyl(0.004, 0.034, segs=10, at=(-0.018, 0.0, 0.017))
  | smooth(angle=45) | mat("sp_legl", color=(0.9, 0.65, 0.24), roughness=0.45)
leg_r = cyl(0.004, 0.034, segs=10, at=(0.018, 0.0, 0.017))
  | smooth(angle=45) | mat("sp_legr", color=(0.9, 0.65, 0.24), roughness=0.45)
`
  },
  {
    file: 'butterfly_stage0.glb',
    code: `
units("m")
leaf = sphere(0.075, segs=22, at=(0.0, 0.0, 0.008)) | scale(1.2, 0.85, 0.14)
  | smooth(angle=45) | mat("cabbage_leaf", color=(0.38, 0.76, 0.34), roughness=0.55)
eggs = [sphere(0.011, segs=14, at=(-0.025 + i * 0.018, (i % 2) * 0.014 - 0.007, 0.024)) | scale(0.85, 0.85, 1.35) for i in range(4)]
  | smooth(angle=45) | mat("egg_yellow", color=(0.98, 0.88, 0.32), roughness=0.32)
`
  },
  {
    file: 'butterfly_stage1.glb',
    code: `
units("m")
leaf = sphere(0.085, segs=22, at=(0.0, 0.0, 0.008)) | scale(1.25, 0.85, 0.14)
  | smooth(angle=45) | mat("cabbage_leaf1", color=(0.38, 0.76, 0.34), roughness=0.55)
segments = [sphere(0.016, segs=16, at=(-0.048 + i * 0.02, sin(i * 0.7) * 0.006, 0.028)) for i in range(6)]
  | smooth(angle=45) | mat("larva_green", color=(0.56, 0.88, 0.28), roughness=0.42)
eye_l = sphere(0.004, segs=10, at=(0.062, -0.008, 0.036))
  | smooth(angle=45) | mat("larva_eyel", color=(0.1, 0.1, 0.1), roughness=0.15)
eye_r = sphere(0.004, segs=10, at=(0.062, 0.008, 0.036))
  | smooth(angle=45) | mat("larva_eyer", color=(0.1, 0.1, 0.1), roughness=0.15)
`
  },
  {
    file: 'butterfly_stage2.glb',
    code: `
units("m")
twig = cyl(0.008, 0.14, segs=14, axis=x, at=(0.0, 0.0, 0.12))
  | smooth(angle=45) | mat("twig_brown", color=(0.48, 0.34, 0.22), roughness=0.72)
pupa = revolve([(0.0, 0.03), (0.018, 0.055), (0.024, 0.088), (0.016, 0.112), (0.005, 0.122), (0.0, 0.124)], segs=20)
  | smooth(angle=45) | mat("pupa_jade", color=(0.68, 0.84, 0.56), roughness=0.38)
`
  },
  {
    file: 'butterfly_stage3.glb',
    code: `
units("m")
body = cyl(0.009, 0.072, segs=16, axis=y, at=(0.0, 0.0, 0.065))
  | smooth(angle=45) | mat("bf_body", color=(0.22, 0.22, 0.26), roughness=0.45)
head = sphere(0.013, segs=14, at=(0.0, 0.042, 0.07))
  | smooth(angle=45) | mat("bf_head", color=(0.18, 0.18, 0.22), roughness=0.4)
wing_ul = sphere(0.052, segs=20, at=(-0.055, 0.018, 0.082)) | scale(1.15, 0.85, 0.08) | rot(0, -18, 12)
  | smooth(angle=45) | mat("bf_wing1", color=(0.98, 0.98, 0.94), roughness=0.38)
wing_ur = sphere(0.052, segs=20, at=(0.055, 0.018, 0.082)) | scale(1.15, 0.85, 0.08) | rot(0, 18, -12)
  | smooth(angle=45) | mat("bf_wing2", color=(0.98, 0.98, 0.94), roughness=0.38)
wing_ll = sphere(0.038, segs=18, at=(-0.042, -0.028, 0.074)) | scale(1.0, 0.85, 0.08) | rot(0, -14, -10)
  | smooth(angle=45) | mat("bf_wing3", color=(0.96, 0.97, 0.9), roughness=0.38)
wing_lr = sphere(0.038, segs=18, at=(0.042, -0.028, 0.074)) | scale(1.0, 0.85, 0.08) | rot(0, 14, 10)
  | smooth(angle=45) | mat("bf_wing4", color=(0.96, 0.97, 0.9), roughness=0.38)
spot_l = sphere(0.011, segs=12, at=(-0.062, 0.022, 0.088)) | scale(1.0, 1.0, 0.2)
  | smooth(angle=45) | mat("bf_spot1", color=(0.14, 0.14, 0.18), roughness=0.35)
spot_r = sphere(0.011, segs=12, at=(0.062, 0.022, 0.088)) | scale(1.0, 1.0, 0.2)
  | smooth(angle=45) | mat("bf_spot2", color=(0.14, 0.14, 0.18), roughness=0.35)
`
  }
];

for (const m of MODELS) {
  const outPath = path.join(OUT_DIR, m.file);
  const tmp = path.join(OUT_DIR, `_tmp_${m.file}.sculta`);
  fs.writeFileSync(tmp, m.code.trim() + '\n', 'utf8');
  try {
    execFileSync('cmd.exe', ['/c', 'sculta.cmd', 'eval', '--strict', '--scene', '--out', outPath, tmp], { stdio: 'pipe' });
    console.log(`[OK] ${m.file} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}
