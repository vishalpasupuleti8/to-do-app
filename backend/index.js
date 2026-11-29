
const express = require('express');
const client = require('prom-client');

const app = express();
const port = 4000;

// =====================================
// PROMETHEUS CONFIGURATION
// =====================================

// Create Prometheus registry
const register = new client.Registry();

// Collect default Node.js metrics
client.collectDefaultMetrics({
    register,
});

// HTTP request counter
const httpRequestCounter = new client.Counter({
    name: 'http_requests_total',
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register],
});

// HTTP request duration histogram
const httpRequestDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.1, 0.3, 0.5, 1, 2, 5],
    registers: [register],
});

// =====================================
// APPLICATION CONFIGURATION
// =====================================

const tasks = {};

app.use(express.static('build'));

app.use(express.json());

// =====================================
// HTTP METRICS MIDDLEWARE
// =====================================

app.use((req, res, next) => {

    // Do not count Prometheus scrape requests
    if (req.path === '/metrics') {
        return next();
    }

    const start = process.hrtime();

    res.on('finish', () => {

        const duration = process.hrtime(start);

        const durationSeconds =
            duration[0] + duration[1] / 1e9;

        const route = req.route?.path
            ? req.baseUrl + req.route.path
            : 'unmatched';

        const labels = {
            method: req.method,
            route: route,
            status_code: String(res.statusCode),
        };

        httpRequestCounter.inc(labels);

        httpRequestDuration.observe(
            labels,
            durationSeconds
        );
    });

    next();
});

// =====================================
// PROMETHEUS METRICS ENDPOINT
// =====================================

app.get('/metrics', async (req, res) => {
    try {
        res.set('Content-Type', register.contentType);
        res.end(await register.metrics());
    } catch (error) {
        res.status(500).end(error.message);
    }
});

// =====================================
// EXISTING TODO APPLICATION ROUTES
// =====================================

app.get('/tasks', (req, res) => {
    res.send(tasks);
});

app.post('/tasks', (req, res) => {

    const requestBody = req.body;

    tasks[requestBody.task_id] = {};

    tasks[requestBody.task_id].taskName =
        requestBody.task_name;

    tasks[requestBody.task_id].status = "undone";

    res.send(tasks[requestBody.task_id]);
});

app.delete('/tasks/:id', (req, res) => {

    const task_id = req.params.id;

    delete tasks[task_id];

    res.send({});
});

// =====================================
// START SERVER
// =====================================

app.listen(port, () => {

    console.log(`Todo app listening at http://localhost:${port}`);

    console.log('GET    ---   /tasks');
    console.log('POST   ---   /tasks');
    console.log('DELETE ---   /tasks');
    console.log('GET    ---   /metrics');
});
