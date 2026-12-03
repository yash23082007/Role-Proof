const express = require('express')
const app = express()
const port = 3000

app.get('/', (req, res) => {
    res.send('hello world')
})
app.get('/twitter', (req, res) => {
    res.send('hello twitter')
})

app.listen(port, () => {
    console.log(`server is running on port ${port}`)
})