import math

# EC2 Table 3.1 — désignations normalisées f_ck (cylindre) / f_ck,cube (cube)
_EC2_CUBE = {
    12: 15, 16: 20, 20: 25, 25: 30, 30: 37,
    35: 45, 40: 50, 45: 55, 50: 60, 55: 67,
    60: 75, 70: 85, 80: 95, 90: 105,
}


def predimension_ps_beam(L: float, w_Ed: float, f_ck: float = 40.0) -> dict:
    """
    Preliminary sizing of a simply supported prestressed rectangular beam.

    L     : span length [m]
    w_Ed  : factored linear load ULS [kN/m]
    f_ck  : characteristic concrete cylinder strength [MPa]

    Returns a dict with dimensions and simplified EC2 checks.
    Sign convention: tension positive, compression negative.
    """
    # 1. Design moment ULS
    M_Ed = w_Ed * L**2 / 8  # kN.m

    # 2. Preliminary height — span-to-depth rule
    if w_Ed < 20:
        ratio = 25
    elif w_Ed > 40:
        ratio = 15
    else:
        ratio = 20
    h = max(math.ceil((L / ratio) / 0.05) * 0.05, 0.40)  # round up to 5 cm, min 40 cm

    # 3. Width — minimum practical
    b = max(math.ceil((0.25 * h) / 0.05) * 0.05, 0.20)  # round up to 5 cm, min 20 cm

    # 4. Section properties (rectangular, all in metres)
    A = b * h
    W = b * h**2 / 6  # section modulus, same top and bottom (symmetric)

    # 5. Required section modulus (SLS compression limit σ ≤ 0.45 f_ck)
    M_SLS = M_Ed / 1.35  # rough quasi-permanent SLS estimate [kN.m]
    W_req = M_SLS / (0.45 * f_ck * 1000)  # [m³]  (f_ck MPa → kN/m² ×1000)
    section_ok = W >= W_req

    # 6. Eccentricity and effective prestress force
    #    Target: no tension at bottom fibre under service load
    #    σ_bot = 0  →  P_eff = M_SLS · A / (W + e · A)
    e = 0.35 * h  # assumed eccentricity below centroid [m]
    P_eff = M_SLS * A / (W + e * A)  # effective prestress after losses [kN]
    eta = 0.80                         # global loss factor (20% losses)
    P0 = P_eff / eta                   # initial prestress at transfer [kN]

    # 7. Tendon area — T15.7 strands (fp0.1k = 1600 MPa, A_strand = 140 mm²)
    fp01k = 1600.0  # MPa
    A_p = (P0 * 1000) / (0.80 * fp01k)  # mm²  (P0 kN → N, then / stress)
    n_strands = math.ceil(A_p / 140.0)
    A_p_actual = n_strands * 140.0  # mm²

    # 8. SLS stress check (elastic, uncracked, consistent kN/m² units → MPa)
    sigma_top = (-P_eff / A + P_eff * e / W - M_SLS / W) / 1000  # MPa
    sigma_bot = (-P_eff / A - P_eff * e / W + M_SLS / W) / 1000  # MPa

    f_ctm = 0.30 * f_ck ** (2.0 / 3.0)  # mean tensile strength EC2 [MPa]
    sigma_c_min = -0.60 * f_ck           # max compression limit EC2 §7.2 [MPa]
    sigma_t_max = f_ctm                   # limited cracking (class 2) [MPa]

    stress_ok = (
        sigma_c_min <= sigma_top <= sigma_t_max
        and sigma_c_min <= sigma_bot <= sigma_t_max
    )

    # 9. Warnings
    warnings = []
    if not section_ok:
        warnings.append("Module de section insuffisant — envisager une hauteur plus grande")
    if sigma_top < sigma_c_min or sigma_bot < sigma_c_min:
        warnings.append("Compression excessive — augmenter la section ou réduire l'excentricité")
    if sigma_top > sigma_t_max or sigma_bot > sigma_t_max:
        warnings.append("Tension en fibre — vérifier la classe de précontrainte ou augmenter P₀")
    if e >= h / 2 - 0.06:
        warnings.append("Excentricité limite — vérifier l'enrobage des câbles (min 60 mm)")

    return {
        "h":          round(h, 3),
        "b":          round(b, 3),
        "M_Ed":       round(M_Ed, 1),
        "M_SLS":      round(M_SLS, 1),
        "P0":         round(P0, 1),
        "P_eff":      round(P_eff, 1),
        "e":          round(e, 3),
        "A_p":        round(A_p, 0),
        "A_p_actual": round(A_p_actual, 0),
        "n_strands":  n_strands,
        "sigma_top":  round(sigma_top, 2),
        "sigma_bot":  round(sigma_bot, 2),
        "stress_ok":  stress_ok,
        "W_section":  round(W, 4),
        "W_req":      round(W_req, 4),
        "section_ok": section_ok,
        "concrete":   f"C{int(f_ck)}/{_EC2_CUBE.get(int(f_ck), int(f_ck) + 10)}",
        "warnings":   warnings,
    }
