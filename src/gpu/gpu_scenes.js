/* ============================================================
   LabV3 · M4 GPU PDE Scenes (gpu/gpu_scenes.js)
   Exposes window.LabV3.gpuScenes.define(H) -> { heat, wave, schrodinger }

   Classic IIFE. Injected inside the host main closure via:
   Object.assign(Ai, window.LabV3.gpuScenes.define({
     rn, Je, nt, vr, en, Ke, MM, bl, St, An, dr, on, _a,
     ci, qf, wl, fi, Le
   }));
   ============================================================ */
(function (global) {
  "use strict";

  var LabV3 = global.LabV3 = global.LabV3 || {};

  var SPECS = [
    {
      id: "heat",
      title: "热传导方程",
      en: "HEAT EQUATION · GPU PDE",
      desc: "在 256²～512² 网格上用双缓冲 FBO 实时求解 u_t = α∇²u，观察热点扩散、守恒与边界条件的影响。",
      formulas: [
        ["热方程", "u_t = \\alpha \\nabla^2 u"],
        ["拉普拉斯", "\\nabla^2 u = u_{xx}+u_{yy}"],
        ["显式 FTCS", "u^{n+1}_{ij}=u^n_{ij}+\\lambda\\,\\Delta_h u^n_{ij},\\ \\lambda=\\alpha\\Delta t/h^2"],
        ["显式稳定", "\\lambda \\le \\tfrac14"],
        ["隐式 Euler", "(I-\\lambda\\Delta_h)u^{n+1}=u^n"],
        ["守恒量", "\\frac{d}{dt}\\iint_\\Omega u\\,\\mathrm dA=0\\quad(\\text{绝热边界})"]
      ],
      insight: "<strong>显式格式的 CFL 枷锁：</strong>网格每加密一倍，显式步长必须缩小四倍；<span class=\"k\">隐式 Crank–Nicolson / backward Euler 用 Jacobi 迭代求解线性系统，可无条件稳定地推进 512² 网格。</span>",
      params: {
        N: { label: "网格 N×N", type: "select", options: ["128", "256", "512"] },
        initial: { label: "初始温度", type: "select", options: ["热点扩散", "双热点", "环形热源", "阶跃初始"] },
        scheme: { label: "时间格式", type: "select", options: ["隐式 implicit", "显式 explicit"] },
        alpha: { label: "扩散系数 α", type: "range", min: 0.02, max: 0.3, step: 0.01, value: 0.1 },
        bc: { label: "边界条件", type: "select", options: ["绝热 Neumann", "恒温 Dirichlet"] }
      },
      substeps: 3,
      height: 1.5,
      div: 1.0,
      cam: [8.2, 6.6, 9.0],
      target: [0, 0.25, 0],
      brushAmp: 0.85,
      brushRad: 0.035,
      statName: "峰值温度 max u"
    },
    {
      id: "wave",
      title: "波动方程",
      en: "WAVE EQUATION · GPU PDE",
      desc: "二维阻尼波动方程 u_tt = c²∇²u − γu_t：中央拨动激发圆形波前，可在反射壁或吸收边界上观察衍射与干涉。",
      formulas: [
        ["波动方程", "u_{tt}=c^2\\nabla^2u-\\gamma u_t"],
        ["辛欧拉离散", "v^{n+1}=v^n+c^2\\Delta t\\Delta_h u^n-\\gamma\\Delta t v^n,\\quad u^{n+1}=u^n+\\Delta t v^{n+1}"],
        ["CFL 条件", "\\frac{c\\Delta t}{h}\\le\\frac{1}{\\sqrt2}"],
        ["波前速度", "v_{\\text{phase}}=c"],
        ["能量泛函", "E=\\tfrac12\\iint\\left(u_t^2+c^2|\\nabla u|^2\\right)\\mathrm dA"],
        ["阻尼衰减", "E'(t)=-\\gamma\\iint u_t^2\\,\\mathrm dA\\le0"]
      ],
      insight: "<strong>看见波前：</strong>圆形波以速度 c 向外传播，遇反射壁叠加形成驻波与干涉条纹；<span class=\"k\">点击曲面可以继续拨动水面，开启吸收边界则让能量无反射地流出计算域。</span>",
      params: {
        N: { label: "网格 N×N", type: "select", options: ["128", "256", "512"] },
        initial: { label: "初始扰动", type: "select", options: ["中央拨动", "双源干涉", "驻波"] },
        c: { label: "波速 c", type: "range", min: 0.3, max: 1.2, step: 0.05, value: 0.85 },
        damping: { label: "阻尼 γ", type: "range", min: 0, max: 0.05, step: 0.002, value: 0.006 },
        bc: { label: "边界条件", type: "select", options: ["反射 Neumann", "吸收 absorbing"] }
      },
      substeps: 3,
      height: 1.15,
      div: 0.85,
      cam: [8.5, 7.2, 9.2],
      target: [0, 0.1, 0],
      brushAmp: 0.75,
      brushRad: 0.03,
      statName: "最大振幅 max |u|"
    },
    {
      id: "schrodinger",
      title: "薛定谔方程",
      en: "SCHRÖDINGER EQUATION · GPU PDE",
      desc: "复波函数 ψ = ψ_R + iψ_I 双通道编码，用酉 Crank–Nicolson 格式求解 iℏψ_t = −(ℏ²/2m)∇²ψ + Vψ，呈现高斯波包穿过双缝后的 |ψ|² 干涉图样。",
      formulas: [
        ["薛定谔方程", "i\\hbar\\psi_t=-\\frac{\\hbar^2}{2m}\\nabla^2\\psi+V\\psi"],
        ["概率密度", "\\rho=|\\psi|^2=\\psi_R^2+\\psi_I^2"],
        ["概率守恒", "\\frac{\\mathrm d}{\\mathrm dt}\\iint|\\psi|^2\\mathrm dA=0"],
        ["Cayley 酉格式", "\\left(1+\\tfrac{i\\Delta t}{2\\hbar}H\\right)\\psi^{n+1}=\\left(1-\\tfrac{i\\Delta t}{2\\hbar}H\\right)\\psi^n"],
        ["双缝势垒", "V(x,y)=V_0\\,\\mathbf 1_{|x-x_0|<\\delta}\\,\\mathbf 1_{y\\notin\\text{slits}}"],
        ["德布罗意波长", "\\lambda=\\frac{2\\pi\\hbar}{p}"]
      ],
      insight: "<strong>双缝干涉来自相位：</strong>波包同时穿过两条狭缝，两条概率幅在屏后叠加，出现明暗相间的 |ψ|² 条纹；<span class=\"k\">提高势垒 V₀ 或加大质量 m 会增强反射，调小缝宽 slit 则让衍射角变大。</span>",
      params: {
        N: { label: "网格 N×N", type: "select", options: ["128", "256", "512"] },
        barrier: { label: "势构型", type: "select", options: ["双缝", "单势垒", "自由空间"] },
        hbar: { label: "约化普朗克常数 ℏ", type: "range", min: 0.4, max: 2.0, step: 0.1, value: 1.0 },
        mass: { label: "质量 m", type: "range", min: 0.5, max: 3.0, step: 0.1, value: 1.0 },
        V0: { label: "势垒高度 V₀", type: "range", min: 0.05, max: 1.2, step: 0.05, value: 0.3 },
        slit: { label: "缝宽", type: "range", min: 0.04, max: 0.16, step: 0.01, value: 0.08 },
        k0: { label: "入射波数 k₀", type: "range", min: 60, max: 240, step: 10, value: 150 }
      },
      substeps: 2,
      height: 2.0,
      div: 0.8,
      cam: [0.2, 10.5, 8.5],
      target: [0, 0.1, 0],
      brushAmp: 0,
      brushRad: 0.03,
      statName: "峰值概率 max |ψ|²"
    }
  ];

  function isPlaying(H) {
    var btn = H.nt && H.nt("#play");
    if (!btn) return true;
    // Host uses "\u275A\u275A" for playing and "\u25B6" for paused
    return String(btn.textContent).indexOf("▶") < 0;
  }

  function makeExperiment(H, spec, bridge) {
    return {
      title: spec.title,
      en: spec.en,
      desc: spec.desc,
      formulas: spec.formulas,
      insight: spec.insight,
      params: spec.params,

      run: function () {
        // Host Sl() does not dispose the previous runtime; do it here to release GPU/FBO resources
        try {
          var lab = global.__lab;
          if (lab && lab.runtime && typeof lab.runtime.dispose === "function") lab.runtime.dispose();
        } catch (e) {}

        H.rn();
        var T = bridge;
        var Le = H.Le || {};
        var rawN = parseInt(Le.N, 10);
        var N = [64, 128, 256, 512].indexOf(rawN) >= 0 ? rawN : 256;
        var params = Object.assign({}, Le);
        params.initial = Le.initial || Le.preset;

        var renderer = (global.__lab && global.__lab.renderer) || null;
        var solver = LabV3.gpu.create({
          preset: spec.id,
          N: N,
          params: params,
          renderer: renderer,
          forceCPU: !!Le.forceCPU
        });
        // No WebGL2 / renderable float texture: keep the experiment alive on 64^2 CPU grid
        if (solver.backend === "cpu" && N > 64) {
          N = 64;
          solver.init(spec.id, N, params);
        }

        var geo = new T.PlaneGeometry(7.6, N, N);
        var baseMat = H.dr(H.Ke.cyan, 0.95);
        var mesh = new H.St(geo, baseMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.02;
        H.Je.add(mesh);
        H.Je.add(H.bl(4.2));

        var uploader = LabV3.gpu.uploadToThreeMesh(mesh, solver, {
          THREE: T,
          renderer: renderer,
          height: spec.height,
          div: spec.div,
          every: 3,
          originalMaterial: baseMat
        });

        // Frame around the computational domain
        var half = 3.8;
        H.Je.add(H.qf([
          [-half, 0, -half], [half, 0, -half], [half, 0, half],
          [-half, 0, half], [-half, 0, -half]
        ], H.Ke.cyan, 1.8, 0.99));

        // Click / drag on the stage injects a Gaussian source (heat / wave)
        var stage = H.nt && H.nt("#stage");
        var onPointer = null;
        var brushPending = false;
        if (stage && stage.addEventListener && spec.brushAmp > 0) {
          onPointer = function (ev) {
            var rect = stage.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            var u = (ev.clientX - rect.left) / rect.width;
            var v = 1 - (ev.clientY - rect.top) / rect.height;
            solver.setBrush(Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v)),
              spec.brushAmp, spec.brushRad);
            brushPending = true;
          };
          stage.addEventListener("pointerdown", onPointer);
        }

        H.en(spec.cam, spec.target);
        var frame = 0;
        var simTime = 0;
        var st = solver.stats();

        function readout() {
          st = solver.stats();
          var rows = [
            ["后端 backend", st.backend + (st.format ? " · " + st.format : "")],
            ["网格规模", st.N + "² = " + (st.N * st.N).toLocaleString() + " cells"],
            [spec.statName, st.max.toFixed(4)],
            ["平均能量", st.energy.toFixed(5)],
            ["帧率 / 步耗", st.fps + " fps · " + st.passMs.toFixed(2) + " ms"],
            ["子步 / 模拟时长", st.substeps + " × / " + simTime.toFixed(2) + " s"]
          ];
          if (H.nt && H.nt("#panelStats")) H.nt("#panelStats").innerHTML = H.vr(rows);
        }
        readout();

        return {
          solver: solver,
          mesh: mesh,
          uploader: uploader,
          stats: function () { return st; },
          update: function (dt, t) {
            frame++;
            if (isPlaying(H)) {
              var d = Math.max(0.0005, Math.min(+dt || 1 / 60, 0.05));
              simTime += d;
              if (brushPending) brushPending = false;
              solver.step(d, spec.substeps);
              uploader.update();
            }
            if (frame % 8 === 0 || frame === 1) readout();
          },
          dispose: function () {
            if (onPointer && stage && stage.removeEventListener) stage.removeEventListener("pointerdown", onPointer);
            try { uploader.dispose(); } catch (e) {}
            try { solver.destroy(); } catch (e) {}
            try {
              if (mesh.geometry && mesh.geometry.dispose) mesh.geometry.dispose();
              if (mesh.material && mesh.material.dispose) mesh.material.dispose();
              if (mesh.parent) mesh.parent.remove(mesh);
            } catch (e) {}
          }
        };
      }
    };
  }

  function define(H) {
    H = H || {};
    var bridge = LabV3.gpu.threeBridge(H);
    if (bridge) LabV3.gpu._THREE = bridge;
    var out = {};
    for (var i = 0; i < SPECS.length; i++) {
      out[SPECS[i].id] = makeExperiment(H, SPECS[i], bridge);
    }
    LabV3.gpuScenes.specs = SPECS;
    return out;
  }

  LabV3.gpuScenes = {
    define: define,
    isPlaying: isPlaying,
    ids: ["heat", "wave", "schrodinger"],
    specs: SPECS
  };
})(typeof window !== "undefined" ? window : globalThis);
