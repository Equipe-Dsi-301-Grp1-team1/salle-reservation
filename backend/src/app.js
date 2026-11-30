
const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();


const roomImageRoutes = require('./routes/roomImageRoutes');

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

app.get('/', (req, res) => {
    res.render('index');
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
});


app.use('/api/agent', roomImageRoutes.apiRouter);
app.use('/agent', roomImageRoutes.viewRouter);

module.exports = app;
