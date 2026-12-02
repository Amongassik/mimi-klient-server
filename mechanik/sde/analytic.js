import { fileURLToPath } from 'node:url';
import { runPythonJson } from '../python.js';

const script = fileURLToPath(new URL('./analytic.py', import.meta.url));

export async function solveAnalytical(nodes) {
    const result = await runPythonJson(script, ['--points', '301'], { nodes });
    if (result.valuesAtNodes?.length !== nodes.length || !Array.isArray(result.points)) {
        throw new Error('Python вернул неполное аналитическое решение');
    }
    return result;
}
