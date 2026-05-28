import json
import os
from dataclasses import dataclass

from flask import Flask, jsonify, render_template, request

from prestressed_beam.predim import predimension_ps_beam


app = Flask(__name__)


DEFAULT_INPUTS = {
    "l_span": 35.0,
    "l_cantilever": 5.0,
    "beam_spacing": 3.0,
    "g_area": 2.5,
    "q_area": 3.0,
    "beam_b": 0.30,
    "beam_h": 0.80,
    "floor_type": "clt",
    "clt_thickness_mm": 160.0,
    "clt_unit_weight": 5.0,
    "d_push_pull": 3.0,
    "show_structure": True,
    "show_moment": True,
    "show_check": True,
}


@dataclass
class CalculationResult:
    l_total: float
    g_line_area: float
    q_line_variable: float
    self_weight: float
    g_line_total: float
    q_design: float
    w_total: float
    w_span: float
    w_cantilever: float
    r_a_model: float
    m_pos_max: float
    x_m_pos: float
    v_max: float
    d_push_pull: float
    x_push: float
    x_pull: float
    m_console: float
    r_push: float
    r_pull: float
    pull_status: str
    m_push_pull: float
    moment_gap: float
    vertical_gap: float
    equilibrium_ok: bool


@dataclass
class CltResult:
    floor_label: str
    thickness_m: float
    recommended_thickness_mm: float
    recommended_source: str
    unit_weight: float
    self_weight_area: float
    self_weight_line: float
    design_line_uls: float
    recommended_self_weight_area: float
    recommended_self_weight_line: float
    recommended_design_line_uls: float


def clt_rule_of_thumb_thickness(spacing_m):
    span_mm = spacing_m * 1000
    raw_mm = span_mm / 20
    steps = [100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320]

    for thickness in steps:
        if thickness >= raw_mm:
            return thickness

    return steps[-1]


def concrete_rule_of_thumb_thickness(spacing_m):
    span_mm = spacing_m * 1000
    raw_mm = max(span_mm / 30, 120)
    steps = [120, 140, 160, 180, 200, 220, 240, 260, 280, 300]

    for thickness in steps:
        if thickness >= raw_mm:
            return thickness

    return steps[-1]


def parse_float(form, key, default):
    raw = form.get(key, default)
    try:
        return float(str(raw).replace(",", "."))
    except (TypeError, ValueError):
        raise ValueError(f"La valeur de {key} doit etre numerique.")


def collect_inputs(form):
    if not form:
        return DEFAULT_INPUTS.copy()

    floor_type = form.get("floor_type", DEFAULT_INPUTS["floor_type"])
    if floor_type not in {"clt", "concrete"}:
        floor_type = DEFAULT_INPUTS["floor_type"]

    values = {
        "l_span": parse_float(form, "l_span", DEFAULT_INPUTS["l_span"]),
        "l_cantilever": parse_float(
            form, "l_cantilever", DEFAULT_INPUTS["l_cantilever"]
        ),
        "beam_spacing": parse_float(
            form, "beam_spacing", DEFAULT_INPUTS["beam_spacing"]
        ),
        "g_area": parse_float(form, "g_area", DEFAULT_INPUTS["g_area"]),
        "q_area": parse_float(form, "q_area", DEFAULT_INPUTS["q_area"]),
        "beam_b": parse_float(form, "beam_b", DEFAULT_INPUTS["beam_b"]),
        "beam_h": parse_float(form, "beam_h", DEFAULT_INPUTS["beam_h"]),
        "floor_type": floor_type,
        "clt_thickness_mm": parse_float(
            form, "clt_thickness_mm", DEFAULT_INPUTS["clt_thickness_mm"]
        ),
        "clt_unit_weight": parse_float(
            form, "clt_unit_weight", DEFAULT_INPUTS["clt_unit_weight"]
        ),
        "d_push_pull": parse_float(
            form, "d_push_pull", DEFAULT_INPUTS["d_push_pull"]
        ),
        "show_structure": form.get("show_structure") == "on",
        "show_moment": form.get("show_moment") == "on",
        "show_check": form.get("show_check") == "on",
    }

    return values


def validate_inputs(values):
    errors = []

    positive_fields = {
        "l_span": "La longueur de la travée suspendue doit etre positive.",
        "l_cantilever": "La longueur de la console doit etre positive.",
        "beam_spacing": "L'entraxe des poutres doit etre positif.",
        "beam_b": "La largeur b de la poutre doit etre positive.",
        "beam_h": "La hauteur h de la poutre doit etre positive.",
        "clt_thickness_mm": "L'epaisseur du plancher doit etre positive.",
        "d_push_pull": "La distance entre les appuis Push-Pull doit etre positive.",
    }

    for field, message in positive_fields.items():
        if values[field] <= 0:
            errors.append(message)

    # Bug 4 fix : poids volumique CLT pertinent seulement pour plancher bois
    if values["floor_type"] == "clt" and values["clt_unit_weight"] <= 0:
        errors.append("Le poids volumique CLT doit etre positif.")

    if values["g_area"] < 0:
        errors.append("La charge permanente surfacique doit etre positive ou nulle.")

    if values["q_area"] < 0:
        errors.append("La charge variable surfacique doit etre positive ou nulle.")

    if values["d_push_pull"] > values["l_cantilever"]:
        errors.append(
            "La distance Push-Pull ne doit pas depasser la longueur de la console."
        )

    return errors


def calculate(values, clt_self_weight_line=0.0):
    l_span = values["l_span"]
    l_cantilever = values["l_cantilever"]
    beam_spacing = values["beam_spacing"]
    g_area = values["g_area"]
    q_area = values["q_area"]
    beam_b = values["beam_b"]
    beam_h = values["beam_h"]
    d_push_pull = values["d_push_pull"]
    x_pull = l_cantilever
    x_push = max(l_cantilever - d_push_pull, 0)

    l_total = l_span + l_cantilever
    g_line_area = g_area * beam_spacing
    q_line_variable = q_area * beam_spacing
    self_weight = beam_b * beam_h * 25.0
    # Bug 2 fix : inclure le poids propre du plancher CLT/béton dans Gk total
    g_line_total = g_line_area + self_weight + clt_self_weight_line
    q_design = 1.35 * g_line_total + 1.5 * q_line_variable
    w_total = q_design * l_total
    w_span = q_design * l_span
    w_cantilever = q_design * l_cantilever
    # Bug 1 fix : R_A = charge travée seulement — la console est reprise par Push-Pull → colonne
    r_a_model = w_span
    m_pos_max = q_design * l_span**2 / 8
    x_m_pos = l_span / 2
    v_max = w_span / 2
    m_console = q_design * l_cantilever**2 / 2
    r_pull = (
        w_cantilever * (l_cantilever / 2 - x_push) / d_push_pull
        if d_push_pull
        else 0
    )
    r_push = w_cantilever - r_pull
    pull_status = "traction" if r_pull < 0 else "compression"
    m_push_pull = r_push * x_push + r_pull * x_pull
    moment_gap = m_push_pull - m_console
    vertical_gap = r_push + r_pull - w_cantilever
    equilibrium_ok = (
        abs(moment_gap) <= max(0.01, abs(m_console) * 0.001)
        and abs(vertical_gap) <= max(0.01, abs(w_cantilever) * 0.001)
    )

    return CalculationResult(
        l_total=l_total,
        g_line_area=g_line_area,
        q_line_variable=q_line_variable,
        self_weight=self_weight,
        g_line_total=g_line_total,
        q_design=q_design,
        w_total=w_total,
        w_span=w_span,
        w_cantilever=w_cantilever,
        r_a_model=r_a_model,
        m_pos_max=m_pos_max,
        x_m_pos=x_m_pos,
        v_max=v_max,
        d_push_pull=d_push_pull,
        x_push=x_push,
        x_pull=x_pull,
        m_console=m_console,
        r_push=r_push,
        r_pull=r_pull,
        pull_status=pull_status,
        m_push_pull=m_push_pull,
        moment_gap=moment_gap,
        vertical_gap=vertical_gap,
        equilibrium_ok=equilibrium_ok,
    )


def calculate_clt(values):
    is_concrete = values["floor_type"] == "concrete"
    if is_concrete:
        recommended_thickness_mm = concrete_rule_of_thumb_thickness(
            values["beam_spacing"]
        )
        floor_label = "Dalle béton armé"
        recommended_source = "règle indicative L/30, minimum 120 mm"
        unit_weight = 25.0
    else:
        recommended_thickness_mm = clt_rule_of_thumb_thickness(values["beam_spacing"])
        floor_label = "Plancher CLT"
        recommended_source = "règle indicative L/20, arrondie à l'épaisseur supérieure"
        unit_weight = values["clt_unit_weight"]

    thickness_m = values["clt_thickness_mm"] / 1000
    recommended_thickness_m = recommended_thickness_mm / 1000
    self_weight_area = thickness_m * unit_weight
    self_weight_line = self_weight_area * values["beam_spacing"]
    design_line_uls = 1.35 * self_weight_line
    recommended_self_weight_area = recommended_thickness_m * unit_weight
    recommended_self_weight_line = recommended_self_weight_area * values["beam_spacing"]
    recommended_design_line_uls = 1.35 * recommended_self_weight_line

    return CltResult(
        floor_label=floor_label,
        thickness_m=thickness_m,
        recommended_thickness_mm=recommended_thickness_mm,
        recommended_source=recommended_source,
        unit_weight=unit_weight,
        self_weight_area=self_weight_area,
        self_weight_line=self_weight_line,
        design_line_uls=design_line_uls,
        recommended_self_weight_area=recommended_self_weight_area,
        recommended_self_weight_line=recommended_self_weight_line,
        recommended_design_line_uls=recommended_design_line_uls,
    )


@app.route("/", methods=["GET", "POST"])
def index():
    errors = []
    values = DEFAULT_INPUTS.copy()

    try:
        values = collect_inputs(request.form if request.method == "POST" else None)
        errors = validate_inputs(values)
    except ValueError as exc:
        errors.append(str(exc))

    calc_values = values if not errors else DEFAULT_INPUTS
    clt_result = calculate_clt(calc_values)
    result = calculate(calc_values, clt_self_weight_line=clt_result.self_weight_line)
    payload = {
        "inputs": values,
        "result": result.__dict__,
        "clt": clt_result.__dict__,
        "errors": errors,
    }

    return render_template(
        "index.html",
        inputs=values,
        result=result,
        clt=clt_result,
        errors=errors,
        payload_json=json.dumps(payload, ensure_ascii=False),
    )


@app.route("/predim", methods=["POST"])
def predim():
    try:
        data = request.get_json(force=True) or {}
        L = float(data.get("L", 0))
        w_Ed = float(data.get("w_Ed", 0))
        f_ck = float(data.get("f_ck", 40))
        if L <= 0 or w_Ed <= 0:
            return jsonify({"error": "L et w_Ed doivent être positifs"}), 400
        return jsonify(predimension_ps_beam(L, w_Ed, f_ck))
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
