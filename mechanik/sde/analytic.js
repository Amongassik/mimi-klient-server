import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./analytic.py', import.meta.url));
const localPython = fileURLToPath(new URL('../../.venv/Scripts/python.exe', import.meta.url));

export function solveAnalytical(nodes) {
    const python = process.env.PYTHON_EXECUTABLE || (existsSync(localPython) ? localPython : 'python');
    return new Promise((resolve, reject) => {
        const child = spawn(python, ['-X', 'utf8', script, '--points', '301'], { windowsHide: true });
        let output = '';
        let errors = '';
        const timeout = setTimeout(() => {
            child.kill();
            reject(new Error('Превышено время вычисления аналитического решения'));
        }, 30000);
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', chunk => { output += chunk; });
        child.stderr.on('data', chunk => { errors += chunk; });
        child.on('error', () => {
            clearTimeout(timeout);
            reject(new Error('Не удалось запустить Python. Проверьте .venv или PYTHON_EXECUTABLE.'));
        });
        child.stdin.on('error', () => {}); // Завершение Python обрабатывается в close.
        child.on('close', code => {
            clearTimeout(timeout);
            if (code !== 0) {
                reject(new Error(`Ошибка Python: ${errors.trim() || `код ${code}`}`));
                return;
            }
            try {
                const result = JSON.parse(output);
                if (result.valuesAtNodes?.length !== nodes.length || !Array.isArray(result.points)) {
                    throw new Error('Неполный результат');
                }
                resolve(result);
            } catch {
                reject(new Error('Python вернул некорректный результат'));
            }
        });
        child.stdin.end(JSON.stringify({ nodes }));
    });
}
