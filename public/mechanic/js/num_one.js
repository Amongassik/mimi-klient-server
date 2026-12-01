const solveButton = document.getElementById('solve-btn')
const methodsInputs = document.querySelectorAll('.radio')
const hRange = document.getElementById('h-value-display')

// Элементы для вывода графика
const answerContainer = document.getElementById('answer-container')
const canvas = document.getElementById('solution-chart')

// Глобальная переменная для хранения экземпляра графика
let chartInstance = null;

const toast = {
    element: document.getElementById('toast'),
    messageEl: document.getElementById('toast-message'),
    closeBtn: document.getElementById('toast-close'),
    timeoutId: null,

    show: function(message, type = 'info') {
        if (this.timeoutId) clearTimeout(this.timeoutId);
        this.messageEl.textContent = message;
        this.element.classList.remove('toast-error');
        if (type === 'error') this.element.classList.add('toast-error');
        this.element.classList.add('show');
        this.timeoutId = setTimeout(() => this.hide(), 5000);
    },

    hide: function() {
        this.element.classList.remove('show');
        if (this.timeoutId) {
            clearTimeout(this.timeoutId);
            this.timeoutId = null;
        }
    }
};

const Method = {
    method: null,
    methods: ['mkr', 'mke'],
    getMethod(id) {
        this.method = this.methods.at(id)
    },
    notNull() {
        return Boolean(this.method)
    }
}

function getMethod() {
    const selectedInput = [...methodsInputs].find(inp => inp.checked);
    if (!selectedInput) {
        toast.show('Метод не выбран', 'error');
        return false;
    }
    const id = Number(selectedInput.id);
    Method.getMethod(id);
    if (!Method.notNull()) {
        toast.show('Неизвестный метод', 'error');
        return false;
    }
    return true;
}

// --- Отрисовка графика ---
function drawChart(X, Y, methodName, analyticalPoints) {
    if (chartInstance) {
        chartInstance.destroy();
    }

    const ctx = canvas.getContext('2d');
    
    const lineColor = methodName === 'mkr' ? '#3b5bdb' : '#e11d48'; 
    const bgColor   = methodName === 'mkr' ? 'rgba(59, 91, 219, 0.1)' : 'rgba(225, 29, 72, 0.1)';

    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            datasets: [{
                label: `y(x) — ${methodName.toUpperCase()}`,
                data: X.map((x, i) => ({ x, y: Y[i] })),
                borderColor: lineColor,
                backgroundColor: bgColor,
                borderWidth: 2,
                pointRadius: 4,
                pointBackgroundColor: '#fff',
                pointBorderColor: lineColor,
                pointBorderWidth: 2,
                tension: 0,
                fill: false,
            }, {
                label: 'Аналитическое решение',
                data: analyticalPoints,
                borderColor: '#15803d',
                borderWidth: 3,
                borderDash: [7, 4],
                pointRadius: 0,
                pointHitRadius: 5,
                tension: 0,
                fill: false,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: true, position: 'top' },
                tooltip: {
                    callbacks: {
                        // В тултипе показываем точные значения
                        label: (ctx) => `${ctx.dataset.label}: x = ${ctx.parsed.x.toFixed(6)}, y = ${ctx.parsed.y.toFixed(9)}`,
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    title: { display: true, text: 'x' },
                    grid: { color: 'rgba(0,0,0,0.05)' }
                },
                y: {
                    title: { display: true, text: 'y(x)' },
                    grid: { color: 'rgba(0,0,0,0.05)' }
                }
            }
        }
    });

    // Показываем контейнер с графиком
    answerContainer.style.display = 'flex';
}

function showComparison(data, methodName) {
    const formulas = document.getElementById('analytical-formulas');
    formulas.replaceChildren();
    for (const formula of data.analytical.formulas) {
        const element = document.createElement('div');
        element.className = 'analytical-formula';
        katex.render(formula, element, { displayMode: true, throwOnError: true, trust: false });
        formulas.append(element);
    }
    const rows = document.createDocumentFragment();
    data.X.forEach((x, i) => {
        const row = document.createElement('tr');
        const values = [x.toFixed(6), data.Y[i].toFixed(9),
            data.analytical.valuesAtNodes[i].toFixed(9), data.errors.absolute[i].toExponential(3)];
        for (const value of values) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.append(cell);
        }
        rows.append(row);
    });
    document.getElementById('comparison-rows').replaceChildren(rows);
    document.getElementById('error-summary').textContent =
        `${methodName.toUpperCase()} · Узлов: ${data.X.length} · Фактический шаг: ${(data.X[1] - data.X[0]).toPrecision(6)} · Максимальная абсолютная ошибка: ${data.errors.maxAbsolute.toExponential(4)}`;
}

async function solve() {
    if (!getMethod()) return;

    const h = +hRange.textContent;
    if (!h || h <= 0) {
        toast.show('Некорректный шаг h', 'error');
        return;
    }

    toast.show('Решаем...');
    solveButton.disabled = true;
    answerContainer.style.display = 'none';
    const methodName = Method.method;

    const data = {
        method: methodName,
        step: h,
    };

    try {
        const res = await fetch('/api/mechanick/sde', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        });

        const result = await res.json().catch(() => null);

        if (!res.ok) {
            const msg = result?.details || result?.error || `Сервер вернул ${res.status}`;
            toast.show(msg, 'error');
            return;
        }

        if (result?.data?.X && result.data.Y && result.data.analytical && result.data.errors) {
            showComparison(result.data, methodName);
            drawChart(result.data.X, result.data.Y, methodName, result.data.analytical.points);
            toast.show('Успешно!');
        } else {
            toast.show('Некорректный ответ от сервера', 'error');
        }
        console.log(result)

    } catch (e) {
        console.error(e);
        toast.show(e.message || 'Ошибка сети', 'error');
    } finally {
        solveButton.disabled = false;
    }
}

solveButton.addEventListener('click', solve)
