import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve('public/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MODELS = [
  {
    file: 'alcohol_lamp.glb',
    code: `
units("m")
glass_body = revolve([(0.0, 0.0), (0.044, 0.0), (0.048, 0.012), (0.045, 0.052), (0.017, 0.072), (0.017, 0.095), (0.013, 0.095), (0.013, 0.070), (0.041, 0.050), (0.043, 0.012), (0.039, 0.004), (0.0, 0.004)], segs=32)
  | mat("lamp_glass", color=(0.88, 0.96, 1.0), roughness=0.06, transmission=0.86, ior=1.5)
alcohol_fuel = cyl(0.039, 0.044, segs=28, z0=0.005)
  | mat("fuel_blue", color=(0.45, 0.78, 0.98), roughness=0.1, alpha=0.72)
ceramic_collar = cyl(0.016, 0.014, segs=24, z0=0.092)
  | mat("collar_white", color=(0.94, 0.94, 0.92), roughness=0.35)
wick = cyl(0.0045, 0.022, segs=16, z0=0.104)
  | mat("cotton_wick", color=(0.95, 0.92, 0.84), roughness=0.85)
flame = revolve([(0.0, 0.122), (0.006, 0.128), (0.0075, 0.138), (0.004, 0.148), (0.0, 0.156)], segs=20)
  | mat("flame_glow", color=(1.0, 0.62, 0.12), emissive=(1.0, 0.55, 0.1), emissive_strength=2.2, roughness=0.2)
cap_parked = cyl(0.015, 0.028, segs=20, at=(0.068, 0.0, 0.0), z0=0.0)
  | mat("brass_cap", color=(0.85, 0.68, 0.25), metallic=0.8, roughness=0.28)
`
  },
  {
    file: 'tripod_gauze.glb',
    code: `
units("m")
ring = pipe(0.068, 0.056, 0.014, segs=32, z0=0.156)
  | mat("iron_ring", color=(0.24, 0.27, 0.31), metallic=0.75, roughness=0.4)
leg_1 = cyl(0.0055, 0.168, segs=14, at=(0.068, 0.0, 0.082)) | rot(0, -10, 0)
  | mat("iron_leg1", color=(0.22, 0.25, 0.29), metallic=0.75, roughness=0.42)
leg_2 = cyl(0.0055, 0.168, segs=14, at=(-0.034, 0.059, 0.082)) | rot(8.7, 5, 0)
  | mat("iron_leg2", color=(0.22, 0.25, 0.29), metallic=0.75, roughness=0.42)
leg_3 = cyl(0.0055, 0.168, segs=14, at=(-0.034, -0.059, 0.082)) | rot(-8.7, 5, 0)
  | mat("iron_leg3", color=(0.22, 0.25, 0.29), metallic=0.75, roughness=0.42)
gauze_frame = box(0.145, 0.145, 0.004, z0=0.171)
  | mat("wire_mesh", color=(0.55, 0.59, 0.63), metallic=0.65, roughness=0.45)
ceramic_center = cyl(0.044, 0.0055, segs=28, z0=0.1715)
  | mat("ceramic_pad", color=(0.94, 0.92, 0.87), roughness=0.75)
`
  },
  {
    file: 'gas_lighter.glb',
    code: `
units("m")
handle = box(0.032, 0.024, 0.088, z0=0.0) | bevel("vertical", 0.006, segs=2)
  | mat("grip_red", color=(0.9, 0.22, 0.2), roughness=0.42)
trigger = box(0.016, 0.014, 0.022, at=(0.016, 0.0, 0.058))
  | mat("trigger_dark", color=(0.18, 0.2, 0.23), roughness=0.45)
collar = cyl(0.013, 0.014, segs=20, z0=0.088)
  | mat("collar_blk", color=(0.2, 0.22, 0.25), roughness=0.4)
barrel = cyl(0.0055, 0.078, segs=18, z0=0.101)
  | mat("steel_barrel", color=(0.78, 0.82, 0.86), metallic=0.85, roughness=0.22)
spark_tip = pipe(0.007, 0.0045, 0.016, segs=18, z0=0.176)
  | mat("tip_metal", color=(0.65, 0.69, 0.74), metallic=0.88, roughness=0.25)
`
  },
  {
    file: 'safety_goggles.glb',
    code: `
units("m")
visor = box(0.15, 0.052, 0.068, at=(0.0, 0.026, 0.036)) | bevel("vertical", 0.016, segs=2)
  | mat("goggle_lens", color=(0.86, 0.96, 1.0), roughness=0.05, transmission=0.84, ior=1.5)
rim_top = box(0.156, 0.056, 0.01, at=(0.0, 0.024, 0.072)) | bevel("vertical", 0.016, segs=2)
  | mat("rim_teal", color=(0.12, 0.68, 0.76), roughness=0.45)
rim_bottom = box(0.156, 0.056, 0.01, at=(0.0, 0.024, 0.005)) | bevel("vertical", 0.016, segs=2)
  | mat("rim_teal2", color=(0.12, 0.68, 0.76), roughness=0.45)
strap_left = box(0.012, 0.095, 0.022, at=(-0.078, -0.042, 0.038))
  | mat("strap_l", color=(0.18, 0.22, 0.28), roughness=0.75)
strap_right = box(0.012, 0.095, 0.022, at=(0.078, -0.042, 0.038))
  | mat("strap_r", color=(0.18, 0.22, 0.28), roughness=0.75)
strap_back = box(0.164, 0.012, 0.022, at=(0.0, -0.088, 0.038))
  | mat("strap_b", color=(0.18, 0.22, 0.28), roughness=0.75)
`
  },
  {
    file: 'human_torso.glb',
    code: `
units("m")
pedestal = cyl(0.115, 0.024, segs=28, z0=0.0)
  | mat("torso_base", color=(0.92, 0.94, 0.96), roughness=0.35)
torso_shell = box(0.21, 0.105, 0.29, at=(0.0, -0.028, 0.17)) | bevel("vertical", 0.036, segs=2)
  | mat("skin_shell", color=(0.95, 0.82, 0.72), roughness=0.55)
neck = cyl(0.036, 0.045, segs=18, at=(0.0, -0.01, 0.335))
  | mat("skin_neck", color=(0.95, 0.82, 0.72), roughness=0.55)
head = sphere(0.066, segs=22, at=(0.0, -0.01, 0.415))
  | mat("skin_head", color=(0.95, 0.82, 0.72), roughness=0.52)
lung_left = sphere(0.046, segs=18, at=(-0.052, 0.036, 0.245)) | scale(0.82, 0.72, 1.35)
  | mat("lung_pink_l", color=(0.96, 0.56, 0.62), roughness=0.45)
lung_right = sphere(0.046, segs=18, at=(0.052, 0.036, 0.245)) | scale(0.82, 0.72, 1.35)
  | mat("lung_pink_r", color=(0.96, 0.56, 0.62), roughness=0.45)
heart = sphere(0.029, segs=18, at=(0.014, 0.052, 0.232)) | scale(0.92, 0.85, 1.18)
  | mat("heart_red", color=(0.86, 0.14, 0.2), roughness=0.35)
liver = box(0.072, 0.042, 0.048, at=(-0.038, 0.044, 0.168)) | bevel("all", 0.012, segs=1)
  | mat("liver_brown", color=(0.58, 0.22, 0.16), roughness=0.4)
stomach = sphere(0.034, segs=18, at=(0.036, 0.046, 0.162)) | scale(1.15, 0.78, 0.92)
  | mat("stomach_peach", color=(0.94, 0.58, 0.42), roughness=0.45)
intestine = torus(0.044, 0.015, segs=22, rings=12, at=(0.0, 0.044, 0.095)) | rot(90, 0, 0)
  | mat("intestine_coral", color=(0.92, 0.68, 0.56), roughness=0.52)
kidney_left = sphere(0.018, segs=14, at=(-0.048, 0.018, 0.125)) | scale(0.75, 0.75, 1.25)
  | mat("kidney_l", color=(0.52, 0.16, 0.2), roughness=0.42)
kidney_right = sphere(0.018, segs=14, at=(0.048, 0.018, 0.125)) | scale(0.75, 0.75, 1.25)
  | mat("kidney_r", color=(0.52, 0.16, 0.2), roughness=0.42)
`
  },
  {
    file: 'human_skeleton.glb',
    code: `
units("m")
stand_base = cyl(0.105, 0.016, segs=24, z0=0.0)
  | mat("skel_base", color=(0.25, 0.29, 0.34), metallic=0.7, roughness=0.35)
stand_pole = cyl(0.008, 0.34, segs=14, at=(0.0, -0.04, 0.016), z0=0.016)
  | mat("skel_pole", color=(0.74, 0.78, 0.82), metallic=0.85, roughness=0.25)
skull = sphere(0.046, segs=20, at=(0.0, 0.0, 0.495)) | scale(0.88, 0.96, 1.08)
  | mat("bone_skull", color=(0.96, 0.94, 0.86), roughness=0.48)
spine = cyl(0.012, 0.22, segs=14, at=(0.0, -0.012, 0.345))
  | mat("bone_spine", color=(0.94, 0.91, 0.82), roughness=0.52)
rib_cage = [torus(0.046 - i * 0.003, 0.006, segs=20, rings=8, at=(0.0, 0.005, 0.425 - i * 0.02)) for i in range(5)]
  | mat("bone_ribs", color=(0.96, 0.93, 0.85), roughness=0.5)
pelvis = box(0.095, 0.046, 0.038, at=(0.0, 0.0, 0.245)) | bevel("all", 0.01, segs=1)
  | mat("bone_pelvis", color=(0.94, 0.91, 0.82), roughness=0.52)
arm_left = cyl(0.009, 0.175, segs=12, at=(-0.072, 0.0, 0.345))
  | mat("bone_arml", color=(0.95, 0.92, 0.84), roughness=0.52)
arm_right = cyl(0.009, 0.175, segs=12, at=(0.072, 0.0, 0.345))
  | mat("bone_armr", color=(0.95, 0.92, 0.84), roughness=0.52)
leg_left = cyl(0.011, 0.205, segs=12, at=(-0.032, 0.0, 0.132))
  | mat("bone_legl", color=(0.95, 0.92, 0.84), roughness=0.52)
leg_right = cyl(0.011, 0.205, segs=12, at=(0.032, 0.0, 0.132))
  | mat("bone_legr", color=(0.95, 0.92, 0.84), roughness=0.52)
`
  },
  {
    file: 'flower_anatomy.glb',
    code: `
units("m")
base = cyl(0.068, 0.016, segs=24, z0=0.0)
  | mat("flower_base", color=(0.92, 0.94, 0.96), roughness=0.4)
stem = cyl(0.011, 0.12, segs=16, z0=0.015)
  | mat("stem_green", color=(0.24, 0.66, 0.3), roughness=0.55)
sepal = cone(0.016, 0.044, 0.036, segs=18, z0=0.122)
  | mat("sepal_green", color=(0.2, 0.58, 0.26), roughness=0.55)
pistil = revolve([(0.0, 0.145), (0.022, 0.155), (0.022, 0.178), (0.008, 0.195), (0.007, 0.232), (0.015, 0.242), (0.0, 0.246)], segs=22)
  | mat("pistil_lime", color=(0.62, 0.86, 0.32), roughness=0.42)
petal_ring = [sphere(0.036, segs=16, at=(0.056 * cos(i * pi / 3), 0.056 * sin(i * pi / 3), 0.185)) | scale(1.0, 1.0, 0.38) for i in range(6)]
  | mat("petal_pink", color=(0.96, 0.38, 0.62), roughness=0.45)
stamen_ring = [cyl(0.0035, 0.065, segs=10, at=(0.03 * cos(i * pi / 3 + 0.5), 0.03 * sin(i * pi / 3 + 0.5), 0.195)) for i in range(6)]
  | mat("stamen_gold", color=(0.98, 0.78, 0.14), roughness=0.38)
stamen_anthers = [sphere(0.0085, segs=12, at=(0.03 * cos(i * pi / 3 + 0.5), 0.03 * sin(i * pi / 3 + 0.5), 0.23)) for i in range(6)]
  | mat("anther_gold", color=(0.96, 0.68, 0.08), roughness=0.35)
`
  },
  {
    file: 'plant_cell.glb',
    code: `
units("m")
cell_wall = pipe(0.115, 0.096, 0.068, segs=6, z0=0.0)
  | mat("wall_green", color=(0.18, 0.55, 0.26), roughness=0.48)
cytoplasm = cyl(0.097, 0.048, segs=6, z0=0.005)
  | mat("cyto_lime", color=(0.76, 0.93, 0.62), roughness=0.42)
vacuole = box(0.082, 0.068, 0.036, at=(-0.018, 0.008, 0.056)) | bevel("all", 0.012, segs=1)
  | mat("vacuole_blue", color=(0.45, 0.82, 0.98), roughness=0.14, transmission=0.55, ior=1.35)
nucleus = sphere(0.028, segs=20, at=(0.044, -0.022, 0.062))
  | mat("nucleus_purple", color=(0.56, 0.28, 0.78), roughness=0.38)
chloroplast_set = [sphere(0.015, segs=14, at=(0.064 * cos(i * 1.15), 0.064 * sin(i * 1.15), 0.058)) | scale(1.3, 0.75, 0.6) for i in range(5)]
  | mat("chloro_emerald", color=(0.1, 0.72, 0.34), roughness=0.35)
`
  },
  {
    file: 'magnifying_glass.glb',
    code: `
units("m")
handle = cyl(0.011, 0.095, segs=18, z0=0.0)
  | mat("mag_handle", color=(0.56, 0.34, 0.18), roughness=0.52)
ferrule = cyl(0.013, 0.016, segs=18, z0=0.092)
  | mat("mag_brass", color=(0.86, 0.7, 0.28), metallic=0.82, roughness=0.25)
rim = torus(0.044, 0.007, segs=28, rings=12, at=(0.0, 0.0, 0.146)) | rot(90, 0, 0)
  | mat("mag_rim", color=(0.16, 0.24, 0.32), metallic=0.5, roughness=0.32)
lens = sphere(0.041, segs=24, at=(0.0, 0.0, 0.146)) | scale(1.0, 0.24, 1.0)
  | mat("mag_lens", color=(0.88, 0.97, 1.0), roughness=0.04, transmission=0.9, ior=1.52)
`
  },
  {
    file: 'electric_motor.glb',
    code: `
units("m")
base = box(0.145, 0.095, 0.016, z0=0.0) | bevel("vertical", 0.006, segs=1)
  | mat("motor_base", color=(0.24, 0.3, 0.38), roughness=0.5)
stator_n = box(0.022, 0.048, 0.068, at=(-0.038, 0.0, 0.05))
  | mat("pole_red", color=(0.88, 0.22, 0.22), roughness=0.4)
stator_s = box(0.022, 0.048, 0.068, at=(0.038, 0.0, 0.05))
  | mat("pole_blue", color=(0.2, 0.44, 0.88), roughness=0.4)
coil = cyl(0.024, 0.044, segs=22, axis=y, at=(0.0, 0.0, 0.058))
  | mat("copper_coil", color=(0.84, 0.46, 0.2), metallic=0.82, roughness=0.28)
shaft = cyl(0.0055, 0.095, segs=14, axis=y, at=(0.0, 0.01, 0.058))
  | mat("steel_shaft", color=(0.8, 0.84, 0.88), metallic=0.9, roughness=0.2)
blade = box(0.064, 0.006, 0.014, at=(0.0, 0.056, 0.058))
  | mat("fan_yellow", color=(0.98, 0.78, 0.14), roughness=0.35)
post_pos = cyl(0.007, 0.022, segs=12, at=(-0.055, 0.032, 0.024))
  | mat("post_red", color=(0.92, 0.18, 0.18), roughness=0.35)
post_neg = cyl(0.007, 0.022, segs=12, at=(0.055, 0.032, 0.024))
  | mat("post_blk", color=(0.15, 0.17, 0.2), roughness=0.35)
`
  },
  {
    file: 'flashlight.glb',
    code: `
units("m")
body = cyl(0.018, 0.125, segs=22, axis=y, at=(0.0, -0.01, 0.028))
  | mat("flash_blue", color=(0.18, 0.48, 0.86), roughness=0.38)
head = cone(0.019, 0.029, 0.042, segs=24) | rot(-90, 0, 0) | move(0.0, 0.052, 0.028)
  | mat("flash_yellow", color=(0.98, 0.78, 0.16), roughness=0.35)
lens = cyl(0.025, 0.006, segs=22, axis=y, at=(0.0, 0.094, 0.028))
  | mat("led_glow", color=(1.0, 0.98, 0.82), emissive=(1.0, 0.95, 0.7), emissive_strength=2.0, roughness=0.15)
button = box(0.01, 0.022, 0.008, at=(0.0, 0.018, 0.048))
  | mat("btn_red", color=(0.9, 0.2, 0.2), roughness=0.4)
`
  },
  {
    file: 'balance_scale.glb',
    code: `
units("m")
base = box(0.165, 0.088, 0.024, z0=0.0) | bevel("vertical", 0.008, segs=1)
  | mat("bal_base", color=(0.24, 0.3, 0.36), roughness=0.45)
pillar = cyl(0.013, 0.145, segs=18, z0=0.022)
  | mat("bal_pillar", color=(0.76, 0.8, 0.84), metallic=0.82, roughness=0.25)
beam = box(0.21, 0.014, 0.016, at=(0.0, 0.0, 0.168))
  | mat("bal_beam", color=(0.86, 0.7, 0.26), metallic=0.8, roughness=0.28)
pan_left_stem = cyl(0.005, 0.042, segs=12, at=(-0.095, 0.0, 0.192))
  | mat("stem_l", color=(0.74, 0.78, 0.82), metallic=0.85, roughness=0.25)
pan_right_stem = cyl(0.005, 0.042, segs=12, at=(0.095, 0.0, 0.192))
  | mat("stem_r", color=(0.74, 0.78, 0.82), metallic=0.85, roughness=0.25)
pan_left = revolve([(0.0, 0.21), (0.042, 0.212), (0.052, 0.224), (0.048, 0.226), (0.039, 0.216), (0.0, 0.215)], segs=24) | move(-0.095, 0.0, 0.0)
  | mat("pan_steel_l", color=(0.84, 0.87, 0.9), metallic=0.88, roughness=0.2)
pan_right = revolve([(0.0, 0.21), (0.042, 0.212), (0.052, 0.224), (0.048, 0.226), (0.039, 0.216), (0.0, 0.215)], segs=24) | move(0.095, 0.0, 0.0)
  | mat("pan_steel_r", color=(0.84, 0.87, 0.9), metallic=0.88, roughness=0.2)
dial = box(0.048, 0.008, 0.028, at=(0.0, 0.018, 0.052))
  | mat("bal_dial", color=(0.96, 0.96, 0.94), roughness=0.4)
`
  },
  {
    file: 'globe.glb',
    code: `
units("m")
base = revolve([(0.0, 0.0), (0.072, 0.0), (0.068, 0.014), (0.042, 0.024), (0.018, 0.048), (0.0, 0.048)], segs=24)
  | mat("globe_wood", color=(0.55, 0.34, 0.18), roughness=0.52)
meridian = torus(0.118, 0.007, segs=28, rings=10, at=(0.0, 0.0, 0.18)) | rot(90, 23.5, 0)
  | mat("globe_brass", color=(0.86, 0.7, 0.28), metallic=0.82, roughness=0.25)
ocean = sphere(0.102, segs=28, at=(0.0, 0.0, 0.18))
  | mat("earth_ocean", color=(0.16, 0.54, 0.88), roughness=0.32)
continent_1 = sphere(0.042, segs=14, at=(0.058, 0.058, 0.215)) | scale(1.1, 0.7, 0.9)
  | mat("land_1", color=(0.28, 0.72, 0.34), roughness=0.58)
continent_2 = sphere(0.046, segs=14, at=(-0.062, -0.045, 0.195)) | scale(0.95, 0.8, 1.1)
  | mat("land_2", color=(0.32, 0.74, 0.36), roughness=0.58)
continent_3 = sphere(0.036, segs=14, at=(0.032, -0.076, 0.145))
  | mat("land_3", color=(0.45, 0.76, 0.34), roughness=0.58)
`
  },
  {
    file: 'volcano_model.glb',
    code: `
units("m")
terrain = box(0.26, 0.24, 0.028, z0=0.0) | bevel("vertical", 0.012, segs=1)
  | mat("vol_ground", color=(0.36, 0.58, 0.28), roughness=0.72)
cone_body = cone(0.115, 0.034, 0.185, segs=24, z0=0.024)
  | mat("vol_rock", color=(0.42, 0.34, 0.28), roughness=0.82)
crater_lava = cyl(0.028, 0.018, segs=18, z0=0.196)
  | mat("lava_core", color=(1.0, 0.34, 0.06), emissive=(1.0, 0.3, 0.04), emissive_strength=2.2, roughness=0.25)
lava_stream_1 = box(0.018, 0.088, 0.016, at=(0.024, 0.042, 0.132)) | rot(52, 0, -18)
  | mat("lava_flow1", color=(1.0, 0.38, 0.08), emissive=(1.0, 0.32, 0.05), emissive_strength=1.8, roughness=0.28)
lava_stream_2 = box(0.016, 0.082, 0.014, at=(-0.03, -0.035, 0.128)) | rot(-50, 0, 26)
  | mat("lava_flow2", color=(1.0, 0.38, 0.08), emissive=(1.0, 0.32, 0.05), emissive_strength=1.8, roughness=0.28)
`
  },
  {
    file: 'rock_specimens.glb',
    code: `
units("m")
tray = box(0.22, 0.15, 0.022, z0=0.0) | bevel("vertical", 0.006, segs=1)
  | mat("tray_wood", color=(0.76, 0.56, 0.34), roughness=0.6)
rock_granite = icosphere(0.024, subdiv=1, at=(-0.065, 0.034, 0.038)) | scale(1.15, 0.9, 0.78)
  | mat("granite", color=(0.76, 0.74, 0.72), roughness=0.75)
rock_basalt = cyl(0.022, 0.034, segs=6, at=(0.0, 0.034, 0.039))
  | mat("basalt", color=(0.24, 0.26, 0.29), roughness=0.82)
rock_sandstone = box(0.044, 0.036, 0.028, at=(0.065, 0.034, 0.036)) | bevel("all", 0.006, segs=1)
  | mat("sandstone", color=(0.86, 0.68, 0.42), roughness=0.8)
rock_limestone = icosphere(0.024, subdiv=1, at=(-0.065, -0.034, 0.036)) | scale(1.1, 0.85, 0.72)
  | mat("limestone", color=(0.92, 0.9, 0.84), roughness=0.7)
rock_marble = icosphere(0.024, subdiv=1, at=(0.0, -0.034, 0.038)) | scale(1.0, 0.95, 0.8)
  | mat("marble", color=(0.96, 0.96, 0.98), roughness=0.28)
rock_obsidian = icosphere(0.024, subdiv=1, at=(0.065, -0.034, 0.038)) | scale(0.95, 1.1, 0.85)
  | mat("obsidian", color=(0.12, 0.13, 0.18), roughness=0.14)
`
  },
  {
    file: 'fossil_sample.glb',
    code: `
units("m")
slab = box(0.145, 0.125, 0.042, z0=0.0) | bevel("all", 0.008, segs=1)
  | mat("fossil_matrix", color=(0.76, 0.68, 0.56), roughness=0.84)
ammonite_outer = torus(0.036, 0.011, segs=24, rings=10, at=(0.0, 0.0, 0.044))
  | mat("shell_outer", color=(0.56, 0.44, 0.3), roughness=0.58)
ammonite_inner = torus(0.018, 0.008, segs=20, rings=8, at=(0.004, 0.0, 0.046))
  | mat("shell_inner", color=(0.62, 0.5, 0.34), roughness=0.55)
ammonite_center = sphere(0.009, segs=12, at=(0.006, 0.0, 0.048))
  | mat("shell_core", color=(0.52, 0.4, 0.28), roughness=0.55)
`
  },
  {
    file: 'telescope.glb',
    code: `
units("m")
tripod_hub = cyl(0.026, 0.024, segs=18, z0=0.22)
  | mat("tele_hub", color=(0.2, 0.24, 0.29), metallic=0.65, roughness=0.38)
leg_1 = cyl(0.008, 0.245, segs=12, at=(0.055, 0.0, 0.115)) | rot(0, -24, 0)
  | mat("tleg1", color=(0.72, 0.76, 0.8), metallic=0.75, roughness=0.3)
leg_2 = cyl(0.008, 0.245, segs=12, at=(-0.028, 0.048, 0.115)) | rot(21, 12, 0)
  | mat("tleg2", color=(0.72, 0.76, 0.8), metallic=0.75, roughness=0.3)
leg_3 = cyl(0.008, 0.245, segs=12, at=(-0.028, -0.048, 0.115)) | rot(-21, 12, 0)
  | mat("tleg3", color=(0.72, 0.76, 0.8), metallic=0.75, roughness=0.3)
mount_yoke = box(0.036, 0.024, 0.048, at=(0.0, 0.0, 0.262))
  | mat("mount_blk", color=(0.18, 0.22, 0.26), metallic=0.6, roughness=0.4)
main_tube = cyl(0.026, 0.29, segs=24, axis=y, at=(0.0, 0.02, 0.305)) | rot(24, 0, 0)
  | mat("tube_white", color=(0.96, 0.97, 0.99), roughness=0.25)
dew_shield = pipe(0.031, 0.026, 0.058, segs=24) | rot(-66, 0, 0) | move(0.0, 0.15, 0.362)
  | mat("dew_navy", color=(0.14, 0.26, 0.46), roughness=0.35)
objective_lens = cyl(0.024, 0.006, segs=20) | rot(-66, 0, 0) | move(0.0, 0.135, 0.356)
  | mat("obj_blue", color=(0.35, 0.75, 1.0), roughness=0.06, transmission=0.8, ior=1.5)
eyepiece = cyl(0.011, 0.048, segs=16, at=(0.0, -0.115, 0.268)) | rot(24, 0, 0)
  | mat("eye_blk", color=(0.16, 0.18, 0.22), roughness=0.38)
`
  },
  {
    file: 'weather_vane.glb',
    code: `
units("m")
base = cyl(0.075, 0.016, segs=24, z0=0.0)
  | mat("wx_base", color=(0.28, 0.34, 0.4), roughness=0.48)
mast = cyl(0.009, 0.245, segs=16, z0=0.015)
  | mat("wx_mast", color=(0.76, 0.8, 0.84), metallic=0.8, roughness=0.25)
cross_ns = cyl(0.004, 0.12, segs=10, axis=y, at=(0.0, 0.0, 0.19))
  | mat("wx_cross1", color=(0.22, 0.26, 0.3), metallic=0.7, roughness=0.35)
cross_ew = cyl(0.004, 0.12, segs=10, axis=x, at=(0.0, 0.0, 0.19))
  | mat("wx_cross2", color=(0.22, 0.26, 0.3), metallic=0.7, roughness=0.35)
vane_shaft = cyl(0.0045, 0.145, segs=10, axis=x, at=(0.0, 0.0, 0.255))
  | mat("vane_gold", color=(0.94, 0.72, 0.18), metallic=0.75, roughness=0.28)
arrow_head = cone(0.016, 0.0, 0.032, segs=12) | rot(0, 90, 0) | move(0.072, 0.0, 0.255)
  | mat("vane_red", color=(0.9, 0.22, 0.2), roughness=0.38)
tail_fin = box(0.034, 0.005, 0.028, at=(-0.068, 0.0, 0.255))
  | mat("vane_fin", color=(0.9, 0.22, 0.2), roughness=0.38)
rain_gauge = pipe(0.018, 0.015, 0.095, segs=22, at=(0.046, 0.0, 0.016), z0=0.016)
  | mat("rain_glass", color=(0.86, 0.96, 1.0), roughness=0.06, transmission=0.85, ior=1.5)
`
  }
];

let okCount = 0;
for (const m of MODELS) {
  const outPath = path.join(OUT_DIR, m.file);
  const tmpScript = path.join(OUT_DIR, `_tmp_${m.file}.sculta`);
  // Automatically apply high-craft smooth shading (42 deg) to every named part before material assignment
  const smoothedCode = m.code
    .trim()
    .replace(/(\n\s*\|\s*mat\()/g, '\n  | smooth(angle=42)$1');
  fs.writeFileSync(tmpScript, smoothedCode + '\n', 'utf8');
  try {
    execFileSync('cmd.exe', ['/c', 'sculta.cmd', 'eval', '--strict', '--scene', '--out', outPath, tmpScript], {
      stdio: 'pipe'
    });
    const stat = fs.statSync(outPath);
    console.log(`[OK] ${m.file} (${(stat.size / 1024).toFixed(1)} KB)`);
    okCount += 1;
  } catch (err) {
    console.error(`[FAIL] ${m.file}:`, err.stderr?.toString() || err.message);
    process.exitCode = 1;
  } finally {
    if (fs.existsSync(tmpScript)) fs.unlinkSync(tmpScript);
  }
}
console.log(`Generated ${okCount}/${MODELS.length} GLB models in ${OUT_DIR}`);
