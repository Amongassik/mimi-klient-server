"""Вариант 10. Уравнение u_t=0.1u_xx с двумя условиями Робена.

u = P(x)t + Q(x)t² + sum(z_n(t)X_n(x)).
P=(22-4x)/7, Q=(2+6x)/7 выполняют неоднородные границы.
X_n=cos(mu_n*x)+3/mu_n*sin(mu_n*x) выполняют однородные границы.
z'_n+lambda_n*z_n=-p_n-2t*q_n, lambda_n=0.1*mu_n².
Проекции начального условия, P и Q вычисляются интегрированием.
"""
import argparse
import json
import math
import sys

import numpy as np
from scipy.integrate import quad
from scipy.optimize import brentq

L = 0.5
KAPPA = 0.1


def spectral_coefficients(terms):
    # Эквивалентное уравнение для корней без ложного корня mu=0.
    # На каждом интервале ((n-1)pi/L, n*pi/L) функция строго возрастает.
    roots = np.array([
        brentq(lambda mu: mu * L - math.atan(3 / mu) - math.atan(0.2 / mu)
               - n * math.pi, max(n * math.pi / L, 1e-12), (n + 1) * math.pi / L)
        for n in range(terms)
    ])
    functions = [lambda x: 2 * x * math.exp(-2 * x),
                 lambda x: (22 - 4 * x) / 7, lambda x: (2 + 6 * x) / 7]
    coefficients = np.empty((3, terms))
    for i, mu in enumerate(roots):
        ratio = 3 / mu
        norm = (L / 2 * (1 + ratio ** 2)
                + (1 - ratio ** 2) * math.sin(2 * mu * L) / (4 * mu)
                + ratio * math.sin(mu * L) ** 2 / mu)
        for j, fn in enumerate(functions):
            # Взвешенная квадратура учитывает высокочастотные sin и cos.
            cosine = quad(fn, 0, L, weight='cos', wvar=mu, epsabs=1e-12)[0]
            sine = quad(fn, 0, L, weight='sin', wvar=mu, epsabs=1e-12)[0]
            coefficients[j, i] = (cosine + ratio * sine) / norm
    return roots, coefficients


def evaluate_series(x, t, roots, coefficients):
    c, p, q = coefficients
    lam = KAPPA * roots ** 2
    time = t[:, None]
    s = time * lam
    one_minus_exp = -np.expm1(-s)
    # Устойчивая форма (s - 1 + exp(-s))/lambda² при малых s.
    second_integral = s - one_minus_exp
    small = s < 1e-3
    z = s[small]
    second_integral[small] = z ** 2 * (0.5 - z / 6 + z ** 2 / 24 - z ** 3 / 120)
    modes = (c * np.exp(-s) - p * one_minus_exp / lam
             - 2 * q * second_integral / lam ** 2)
    basis = np.cos(roots[:, None] * x) + 3 / roots[:, None] * np.sin(roots[:, None] * x)
    lift = time * (22 - 4 * x) / 7 + time ** 2 * (2 + 6 * x) / 7
    return lift + modes @ basis


def solve_analytical(x, t, terms):
    roots, coefficients = spectral_coefficients(terms)
    values = evaluate_series(x, t, roots, coefficients)
    half = terms // 2
    coarse = evaluate_series(x, t, roots[:half], coefficients[:, :half])
    positive = t > 0
    series_difference = float(np.max(np.abs(values[positive] - coarse[positive]))) if positive.any() else 0
    initial = 2 * x * np.exp(-2 * x)
    initial_series_error = 0.0
    if (t == 0).any():
        initial_series_error = float(np.max(np.abs(values[t == 0] - initial)))
        # При t=0 аналитическое решение задано точно начальным условием.
        # Погрешность усечения ряда на этом слое возвращаем отдельно.
        values[t == 0] = initial
    return {
        'u': values.tolist(),
        'terms': terms,
        'seriesDifference': series_difference,
        'initialSeriesError': initial_series_error,
        'firstRoots': roots[:3].tolist(),
        'formulas': [
            r'u_{\text{ан}}(x,t)=P(x)t+Q(x)t^2+\sum_{n=1}^{K}z_n(t)X_n(x)',
            r'P(x)=\frac{22-4x}{7},\quad Q(x)=\frac{2+6x}{7},\quad X_n(x)=\cos(\mu_n x)+\frac{3}{\mu_n}\sin(\mu_n x)',
            r'(0.6-\mu_n^2)\sin(0.5\mu_n)+3.2\mu_n\cos(0.5\mu_n)=0,\quad \mu_n>0,\quad \lambda_n=0.1\mu_n^2',
            r'z_n(t)=c_ne^{-\lambda_nt}-\frac{p_n}{\lambda_n}(1-e^{-\lambda_nt})-2q_n\left[\frac{t}{\lambda_n}-\frac{1-e^{-\lambda_nt}}{\lambda_n^2}\right]',
            r'N_n=\int_0^{0.5}X_n^2(x)\,dx,\quad c_n=\frac{\int_0^{0.5}2xe^{-2x}X_n(x)\,dx}{N_n}',
            r'p_n=\frac{\int_0^{0.5}P(x)X_n(x)\,dx}{N_n},\quad q_n=\frac{\int_0^{0.5}Q(x)X_n(x)\,dx}{N_n}',
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--terms', type=int, default=256)
    args = parser.parse_args()
    data = json.load(sys.stdin)
    x, t = np.asarray(data['x'], dtype=float), np.asarray(data['t'], dtype=float)
    if not 4 <= args.terms <= 1024 or x.ndim != 1 or t.ndim != 1 or not x.size or not t.size:
        raise ValueError('Некорректные параметры ряда или сетки')
    if x.size * t.size > 250000 or not np.isfinite(x).all() or not np.isfinite(t).all():
        raise ValueError('Некорректная или слишком большая сетка')
    if (x < 0).any() or (x > L + 1e-12).any() or (t < 0).any() or (t > 10 + 1e-12).any():
        raise ValueError('Сетка должна принадлежать [0, 0.5] × [0, 10]')
    print(json.dumps(solve_analytical(x, t, args.terms), allow_nan=False))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
