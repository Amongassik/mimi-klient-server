const solveButton = document.getElementById('solve-btn');
const plotDiv = document.getElementById('plot-3d');
const panel = document.getElementById('heat-comparison');
const statusText = document.getElementById('heat-status');
const layerInput = document.getElementById('time-layer');
let solution = null;
let surfaceReady = false;

function layerTrace() {
    const k = Number(layerInput.value);
    return {
        type: 'scatter3d',
        mode: 'lines+markers',
        x: solution.x,
        y: solution.x.map(() => solution.t[k]),
        z: solution.u[k],
        name: `Слой t = ${solution.t[k].toFixed(4)} с`,
        line: { color: '#ff0000', width: 12 },
        marker: { color: '#ff0000', size: 3 },
        hovertemplate: 'Выбранный слой<br>x = %{x:.4f}<br>t = %{y:.4f}<br>u = %{z:.6f}<extra></extra>',
    };
}

function updateLayerOnSurface() {
    if (!surfaceReady) return;
    const trace = layerTrace();
    Plotly.restyle(plotDiv, {
        x: [trace.x], y: [trace.y], z: [trace.z], name: trace.name,
    }, [1]);
}

function showLayer() {
    const k = Number(layerInput.value);
    const { x, t, u, analytical, errors } = solution;
    document.getElementById('time-layer-value').textContent = `k = ${k}, t = ${t[k].toFixed(6)} с`;
    document.getElementById('heat-error-summary').textContent =
        `Максимальная ошибка на слое: ${errors.maxByLayer[k].toExponential(5)}. За весь расчёт: ${errors.maxAbsolute.toExponential(5)}.`;
    const rows = document.createDocumentFragment();
    x.forEach((value, i) => {
        const row = document.createElement('tr');
        const exact = analytical.u[k][i];
        const cells = [t[k].toFixed(6), value.toFixed(6), u[k][i].toFixed(9),
            exact.toFixed(9), Math.abs(u[k][i] - exact).toExponential(5)];
        for (const text of cells) {
            const cell = document.createElement('td');
            cell.textContent = text;
            row.append(cell);
        }
        rows.append(row);
    });
    document.getElementById('heat-comparison-rows').replaceChildren(rows);
    updateLayerOnSurface();
}

function showComparison(data) {
    const formulas = document.getElementById('heat-formulas');
    formulas.replaceChildren();
    for (const formula of data.analytical.formulas) {
        const element = document.createElement('div');
        element.className = 'analytical-formula';
        katex.render(formula, element, { displayMode: true, throwOnError: true, trust: false });
        formulas.append(element);
    }
    const { terms, seriesDifference, initialSeriesError } = data.analytical;
    document.getElementById('heat-series-summary').textContent =
        `K = ${terms}. Максимальное расхождение сумм из ${terms / 2} и ${terms} членов при t > 0: ${seriesDifference.toExponential(5)}. ` +
        `Погрешность ряда для начального распределения в узлах: ${initialSeriesError.toExponential(5)}.`;
    solution = data;
    layerInput.max = data.t.length - 1;
    layerInput.value = data.t.length - 1;
    showLayer();
    panel.hidden = false;
}

async function solve() {
    const n = Number(document.getElementById('n-value-display').textContent);
    const m = Number(document.getElementById('m-value-display').textContent);
    solveButton.disabled = true;
    surfaceReady = false;
    panel.hidden = true;
    statusText.textContent = 'Вычисляем численное решение и аналитический ряд…';
    try {
        const res = await fetch('/api/mechanic/scheme', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stepX: n, stepT: m }),
        });
        const raw = await res.json();
        if (!res.ok) throw new Error(raw.details || raw.error || `Ошибка сервера ${res.status}`);
        const result = raw.data;
        if (!result?.analytical || !result.errors) throw new Error('Неполный ответ сервера');
        showComparison(result);
        if (typeof Plotly !== 'undefined') {
            await drawSurface(result);
            surfaceReady = true;
            updateLayerOnSurface();
            statusText.textContent = 'Расчёт завершён.';
        } else {
            statusText.textContent = 'Таблица рассчитана. Библиотека численного графика Plotly не загрузилась.';
        }
    } catch (error) {
        panel.hidden = true;
        statusText.textContent = error.message;
    } finally {
        solveButton.disabled = false;
    }
}

function drawSurface({ x, t, u }) {
    return Plotly.react(plotDiv, [{
        type: 'surface', x, y: t, z: u,
        colorscale: 'Viridis', colorbar: { title: 'u' },
        hovertemplate: 'x = %{x:.4f}<br>t = %{y:.4f}<br>u = %{z:.6f}<extra></extra>',
    }, layerTrace()], {
        title: 'Численное решение u(x, t)', height: 600,
        uirevision: 'heat-surface',
        showlegend: true,
        legend: { x: 0, y: 1 },
        scene: {
            xaxis: { title: 'x' }, yaxis: { title: 't' }, zaxis: { title: 'u' },
            camera: { eye: { x: 1.6, y: -1.6, z: 1.0 } },
        },
        margin: { l: 0, r: 0, t: 40, b: 0 },
    }, { responsive: true });
}

layerInput.addEventListener('input', () => { if (solution) showLayer(); });
solveButton.addEventListener('click', solve);
