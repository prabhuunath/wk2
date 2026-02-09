const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve static files
app.use(express.static(__dirname));

app.get('/', (req, res) => {
    res.sendFile(__dirname + '/index.html');
});

// Store active frequencies and users
const activeFrequencies = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-frequency', (frequency) => {
        // Leave previous frequency
        if (socket.currentFrequency) {
            socket.leave(socket.currentFrequency);
            socket.to(socket.currentFrequency).emit('user-left', socket.id);
        }

        socket.currentFrequency = frequency;
        socket.join(frequency);
        
        // Get users in this frequency
        const room = io.sockets.adapter.rooms.get(frequency);
        const users = room ? Array.from(room).filter(id => id !== socket.id) : [];
        
        // Notify existing users
        socket.to(frequency).emit('user-joined', socket.id);
        
        // Send existing users to new user
        socket.emit('current-users', users);
        
        console.log(`${socket.id} joined ${frequency}`);
    });

    // WebRTC signaling
    socket.on('offer', (data) => {
        socket.to(data.to).emit('offer', {
            from: socket.id,
            offer: data.offer
        });
    });

    socket.on('answer', (data) => {
        socket.to(data.to).emit('answer', {
            from: socket.id,
            answer: data.answer
        });
    });

    socket.on('ice-candidate', (data) => {
        socket.to(data.to).emit('ice-candidate', {
            from: socket.id,
            candidate: data.candidate
        });
    });

    socket.on('audio-transmission-start', () => {
        if (socket.currentFrequency) {
            socket.to(socket.currentFrequency).emit('audio-transmission-start', socket.id);
        }
    });

    socket.on('audio-transmission-end', () => {
        if (socket.currentFrequency) {
            socket.to(socket.currentFrequency).emit('audio-transmission-end', socket.id);
        }
    });

    socket.on('disconnect', () => {
        if (socket.currentFrequency) {
            socket.to(socket.currentFrequency).emit('user-left', socket.id);
        }
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
