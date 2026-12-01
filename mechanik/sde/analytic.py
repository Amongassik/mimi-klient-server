"""Аналитическое решение краевой задачи варианта 10 через функции Эйри."""
import argparse
import json
import math
import sys

from scipy.integrate import quad
from scipy.special import airy


A, B = 1.3, 1.6


def components(x):
    ai, dai, bi, dbi = airy(x + 0.5625)
    ia = quad(lambda t: 0.5 * math.exp(0.75 * t) * airy(t + 0.5625)[0],
              A, x, epsabs=1e-12, epsrel=1e-12)[0]
    ib = quad(lambda t: 0.5 * math.exp(0.75 * t) * airy(t + 0.5625)[2],
              A, x, epsabs=1e-12, epsrel=1e-12)[0]
    factor = math.exp(-0.75 * x)
    particular = math.pi * (bi * ia - ai * ib)
    derivative = math.pi * (dbi * ia - dai * ib)
    # Две однородные части, частная часть и их производные по x.
    return (factor * ai, factor * bi, factor * particular,
            factor * (dai - 0.75 * ai), factor * (dbi - 0.75 * bi),
            factor * (derivative - 0.75 * particular))


def solve_analytical(nodes, point_count):
    left, right = components(A), components(B)
    # -y'(A) + 2y(A) = 1, y(B) = 3.
    m11, m12 = 2 * left[0] - left[3], 2 * left[1] - left[4]
    rhs1, rhs2 = 1 - (2 * left[2] - left[5]), 3 - right[2]
    determinant = m11 * right[1] - m12 * right[0]
    c1 = (rhs1 * right[1] - m12 * rhs2) / determinant
    c2 = (m11 * rhs2 - rhs1 * right[0]) / determinant

    def value(x):
        parts = components(x)
        return c1 * parts[0] + c2 * parts[1] + parts[2]

    points = [{"x": A + (B - A) * i / (point_count - 1)}
              for i in range(point_count)]
    for point in points:
        point["y"] = value(point["x"])

    return {
        "points": points,
        "valuesAtNodes": [value(x) for x in nodes],
        "constants": {"C1": c1, "C2": c2},
        "boundaryResiduals": {
            "left": c1 * m11 + c2 * m12 + 2 * left[2] - left[5] - 1,
            "right": value(B) - 3,
        },
        "formulas": [
            r"y_{\text{ан}}(x)=e^{-0.75x}\left[C_1 A(x)+C_2 B(x)+\pi\left(B(x)I_A(x)-A(x)I_B(x)\right)\right]",
            r"A(x)=\operatorname{Ai}(x+0.5625),\qquad B(x)=\operatorname{Bi}(x+0.5625)",
            r"I_A(x)=\frac12\int_{1.3}^{x}e^{0.75t}A(t)\,dt,\qquad I_B(x)=\frac12\int_{1.3}^{x}e^{0.75t}B(t)\,dt",
            rf"C_1\approx {c1:.10f},\qquad C_2\approx {c2:.10f}",
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--points", type=int, default=301)
    args = parser.parse_args()
    nodes = json.load(sys.stdin)["nodes"]
    if not 2 <= args.points <= 2001:
        raise ValueError("Число точек должно быть от 2 до 2001")
    if not isinstance(nodes, list) or not nodes or len(nodes) > 10001:
        raise ValueError("Некорректное число узлов")
    if any(not isinstance(x, (int, float)) or not math.isfinite(x)
           or x < A - 1e-12 or x > B + 1e-12 for x in nodes):
        raise ValueError("Узлы должны принадлежать отрезку [1.3, 1.6]")
    print(json.dumps(solve_analytical(nodes, args.points), allow_nan=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
