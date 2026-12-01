/**
 * Метод конечных элементов (МКЭ)
 */
import { Conditions } from "./cond.js";
import { TriagonalSolver } from "../run-through.js";

function integrateSimpson(fn, left, right) {
    const middle = (left + right) / 2;
    return (right - left) / 6 * (fn(left) + 4 * fn(middle) + fn(right));
}

function buildLocalElement(left, right) {
    const h = right - left;
    const N = [x => (right - x) / h, x => (x - left) / h];
    const dN = [-1 / h, 1 / h];
    const { p, q, f } = Conditions;
    const integrate = fn => integrateSimpson(fn, left, right);
    const K = [[], []];
    const F = [];

    for (let r = 0; r < 2; r++) {
        F[r] = integrate(x => -f(x) * N[r](x));
        for (let s = 0; s < 2; s++) {
            const K1 = integrate(() => dN[r] * dN[s]);
            const K2 = integrate(x => -p(x) * N[r](x) * dN[s]);
            const K3 = integrate(x => -q(x) * N[r](x) * N[s](x));
            K[r][s] = K1 + K2 + K3;
        }
    }
    return { K, F };
}

export function solveMKE(h) {
    const a = Conditions.start;
    const b = Conditions.end;

    const n = Math.round((b - a) / h);
    const actualH = (b - a) / n;

    const X = [];
    for (let i = 0; i <= n; i++) {
        X.push(a + i * actualH);
    }

    const A = new Array(n + 1).fill(0);
    const B = new Array(n + 1).fill(0);
    const C = new Array(n + 1).fill(0);
    const D = new Array(n + 1).fill(0);

    for (let i = 0; i < n; i++) {
        const { K, F } = buildLocalElement(X[i], X[i + 1]);
        B[i] += K[0][0];
        C[i] += K[0][1];
        A[i + 1] += K[1][0];
        B[i + 1] += K[1][1];
        D[i] += F[0];
        D[i + 1] += F[1];
    }

    // --- УЧЕТ ГРАНИЧНЫХ УСЛОВИЙ ---
    const left = Conditions.leftBound;
    const right = Conditions.rightBound;

    // 1. Левое условие (Робен): -y'(1.3) + 2y(1.3) = 1
    if (left.type === 'Robin') {
        // Левый граничный член после интегрирования по частям.
        B[0] -= left.beta / left.alpha;
        D[0] -= left.gamma / left.alpha;
    } else if (left.type === 'Dirichle' || left.type === 'Dirichlet') {
        B[0] = 1; D[0] = left.value; C[0] = 0;
    }

    // 2. Правое условие (Дирихле): y(1.6) = 3
    if (right.type === 'Dirichle' || right.type === 'Dirichlet') {
        D[n - 1] -= C[n - 1] * right.value;
        C[n - 1] = 0; // Обнуляем связь, так как y_n уже известно
        
        B[n] = 1;
        D[n] = right.value;
        A[n] = 0;
        C[n] = 0;
    }

    const Y = TriagonalSolver.solve(A, B, C, D);

    return { X, Y };
}