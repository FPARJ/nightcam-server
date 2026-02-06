const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

app.use(express.static('.'));

const PORT = process.env.PORT || 3000;

// SINGLE io declaration with all configuration
const io = new Server(server, {
    cors: { 
        origin: "*", 
        methods: ["GET", "POST"],
        credentials: true
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000
});

const users = new Map();
const pendingCalls = new Map();

app.get('/', (req, res) => {
    res.send('NightOS Server Running - Active Users: ' + users.size);
});

app.get('/status', (req, res) => {
    res.json({
        status: 'online',
        users: users.size,
        pendingCalls: pendingCalls.size,
        uptime: process.uptime()
    });
});

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);
    
    socket.on('register', (data) => {
        const { code, name } = data;
        for (let [key, value] of users) {
            if (value.socketId === socket.id) users.delete(key);
        }
        users.set(code, { socketId: socket.id, name: name || 'NightOS User', code });
        socket.nightCode = code;
        socket.userName = name || 'NightOS User';
        socket.emit('registered', { success: true, code });
        console.log('Registered:', code, 'Total users:', users.size);
    });
    
    // Video calls
    socket.on('call-user', (data) => {
        const { targetCode, offer } = data;
        const target = users.get(targetCode);
        
        if (!target) return socket.emit('user-unavailable', { code: targetCode });
        if (target.socketId === socket.id) return socket.emit('call-error', { error: 'Cannot call yourself' });
        
        pendingCalls.set(socket.nightCode, { targetCode, offer, timestamp: Date.now() });
        io.to(target.socketId).emit('incoming-call', { 
            callerCode: socket.nightCode, 
            callerName: socket.userName, 
            offer 
        });
        console.log('Call:', socket.nightCode, '->', targetCode);
    });
    
    socket.on('answer-call', (data) => {
        const caller = users.get(data.callerCode);
        if (caller) {
            io.to(caller.socketId).emit('call-answered', { 
                targetCode: socket.nightCode, 
                answer: data.answer 
            });
            pendingCalls.delete(data.callerCode);
        }
    });
    
    socket.on('reject-call', (data) => {
        const caller = users.get(data.callerCode);
        if (caller) io.to(caller.socketId).emit('call-rejected');
        pendingCalls.delete(data.callerCode);
    });
    
    socket.on('ice-candidate', (data) => {
        const target = users.get(data.targetCode);
        if (target) io.to(target.socketId).emit('ice-candidate', { 
            from: socket.nightCode, 
            candidate: data.candidate 
        });
    });
    
    socket.on('end-call', (data) => {
        const target = users.get(data.targetCode);
        if (target) io.to(target.socketId).emit('call-ended');
    });
    
    // Chat messages
    socket.on('chat-message', (data) => {
        const target = users.get(data.to);
        if (target) {
            io.to(target.socketId).emit('chat-message', {
                from: data.from,
                fromName: data.fromName,
                text: data.text,
                time: data.time
            });
        }
    });
    
    // Group messages
    socket.on('group-message', (data) => {
        // Forward to all group members except sender
        data.members.forEach(memberCode => {
            if (memberCode !== socket.nightCode) {
                const member = users.get(memberCode);
                if (member) {
                    io.to(member.socketId).emit('group-message', {
                        groupId: data.groupId,
                        from: data.from,
                        text: data.text,
                        time: data.time,
                        isGroup: true
                    });
                }
            }
        });
    });
    
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        if (socket.nightCode) {
            for (let [key, value] of pendingCalls) {
                if (value.targetCode === socket.nightCode) {
                    const caller = users.get(key);
                    if (caller) io.to(caller.socketId).emit('user-unavailable', { code: socket.nightCode });
                    pendingCalls.delete(key);
                }
            }
            users.delete(socket.nightCode);
        }
    });
});

setInterval(() => {
    const now = Date.now();
    for (let [key, value] of pendingCalls) {
        if (now - value.timestamp > 30000) {
            const caller = users.get(key);
            if (caller) io.to(caller.socketId).emit('call-timeout');
            pendingCalls.delete(key);
        }
    }
}, 30000);

server.listen(PORT, '0.0.0.0', () => {
    console.log(`NightOS Server running on port ${PORT}`);
});