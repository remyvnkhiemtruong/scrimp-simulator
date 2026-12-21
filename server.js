const express = require('express');
const path = require('path');
const app = express();
app.use('/three', express.static(path.join(__dirname, 'node_modules/three')));
app.use('/leaflet', express.static(path.join(__dirname, 'node_modules/leaflet/dist')));
app.use(express.static(path.join(__dirname, 'public')));
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Mở trình duyệt: http://localhost:${port}`));
