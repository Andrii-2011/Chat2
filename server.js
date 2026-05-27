const http = require("http")
const fs = require("fs")
const path = require("path")
const db = require("./database")
const cookie = require("cookie")

require("dotenv").config()
const PORT = process.env.PORT || 3000

const indexHtmlFile = fs.readFileSync(path.join(__dirname, "static", "index.html"))
const loginFile = fs.readFileSync(path.join(__dirname, "static", "login.html"))
const registerHtmlFile = fs.readFileSync(path.join(__dirname, "static", "register.html"))
const scriptAuthFile = fs.readFileSync(path.join(__dirname, "static", "auth.js"))
const scriptFile = fs.readFileSync(path.join(__dirname, "static", "script.js"))
const styleFile = fs.readFileSync(path.join(__dirname, "static", "style.css"))
const valiAuthTokens = []

const server = http.createServer((req, res) => {

   

    if (req.method === "GET") {
        switch (req.url) {
            case "/register": return res.end(registerHtmlFile)
            case "/style.css": 
                res.writeHead(200, { "Content-Type": "text/css"})
                return res.end(styleFile)
            case "/auth.js": return res.end(scriptAuthFile)
            case "/login": return res.end(loginFile)
            default: return guarded(req, res)
        }
    }

    if (req.method === "POST") {
        switch (req.url) {
            case "/api/register": return registerUser(req, res)
            case "/api/login": return login(req, res)
            default: return guarded(req, res)
        }
    }
    res.statusCode == 404
    return res.end("Error 404")
})


server.listen(PORT, "0.0.0.0", () => {
    console.log("Server running on port: ", PORT)
})

const { Server } = require("socket.io")
const io = new Server(server)

io.use((socket, next) => {
    const cookie = socket.handshake.auth.cookie
    const credentionals = getCredentionals(cookie)
    if(!credentionals) {
        next(new Error("no auth"))
    }

    socket.credentionals = credentionals
    next()
})

io.on("connection", async (socket) => {
    console.log("user connected id = " + socket.id)

    let userNickname = socket.credentionals?.login
    let user_id = socket.credentionals?.user_id

    let messages = await db.getMessages()
    socket.emit("all_messages", messages)
    socket.on("new_message", (message) => {
        console.log(socket.id + ":" + message)
        db.addMessage(message, user_id)
        io.emit("message", userNickname + ":" + message)
    })
})

function guarded(req, res) {
    const credentionals = getCredentionals(req.headers?.cookie)
    if (!credentionals) {
        res.writeHead(302, { "Location": "/login" })
        return res.end()
    }

    if (req.method === "GET") {
        switch (req.url) {
            case "/": return res.end(indexHtmlFile)
            case "/script.js": return res.end(scriptFile)
        }
    }

}

function getCredentionals(c = "") {
    const cookies = cookie.parse(c)
    const token = cookies?.token
    if (!token || !valiAuthTokens.includes(token)) return null
    const [user_id, login] = token.split(".")
    if (!user_id || !login) return null
    return { user_id, login }
}

function registerUser(req, res) {
    let data = ""
    req.on("data", function (chunk) {
        data += chunk
    })

    req.on("end", async function () {

        try {
            const user = JSON.parse(data)
            if (!user.login || !user.password) {
                return res.end("Login or password empty")
            }

            if (await db.isUserExist(user.login)) {
                return res.end("User already exist")
            }

            await db.addUser(user)
            return res.end("Registration is sucessful")
        } catch (error) {
            return res.end(error)
        }
    })

}


async function login(req, res) {
    let data = ''
    req.on('data', function (chunk) {
        data += chunk
    })
    req.on("end", async function () {
        try {
            const user = JSON.parse(data)
            const token = await db.getAuthToken(user)
            valiAuthTokens.push(token)
            res.writeHead(200)
            res.end(token)
        }
        catch (e) {
            res.writeHead(500)
            return res.end("Error:" + e)
        }
    })
}

