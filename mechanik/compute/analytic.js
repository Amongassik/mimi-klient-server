import { fileURLToPath } from 'node:url';
import { runPythonJson } from '../python.js';

const script = fileURLToPath(new URL('./analytic.py', import.meta.url));

export async function solveHeatAnalytical(x, t) {
    const result = await runPythonJson(script, ['--terms', '256'], { x, t });
    if (result.u?.length !== t.length || result.u.some(row => row.length !== x.length || row.some(v => !Number.isFinite(v)))) {
        throw new Error('Python вернул неверную размерность аналитического решения');
    }
    return result;
}
