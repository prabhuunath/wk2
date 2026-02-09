const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Store active frequencies and users
const activeFrequencies = new Map(); // frequency -> array of socketIds

io.on('connection', (socket) => {
    console.log('New user connected:', socket.id);

    // Join a frequency channel
    socket.on('join-frequency', (frequency) => {
        // Leave previous frequency if any
        if (socket.currentFrequency) {
            leaveFrequency(socket);
        }

        socket.currentFrequency = frequency;
        
        // Initialize frequency if not exists
        if (!activeFrequencies.has(frequency)) {
            activeFrequencies.set(frequency, new Set());
        }
        
        // Add user to frequency
        activeFrequencies.get(frequency).add(socket.id);
        
        // Join socket room for this frequency
        socket.join(frequency);
        
        console.log(`User ${socket.id} joined frequency ${frequency}`);
        
        // Notify others in the frequency
        socket.to(frequency).emit('user-joined', socket.id);
        
        // Send list of current users to the new user
        const users = Array.from(activeFrequencies.get(frequency))
            .filter(id => id !== socket.id);
        socket.emit('current-users', users);
    });

    // Handle signaling for WebRTC
    socket.on('signal', ({ to, signal }) => {
        io.to(to).emit('signal', {
            from: socket.id,
            signal: signal
        });
    });

    // Handle audio transmission status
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

    // Handle disconnect
    socket.on('disconnect', () => {
        leaveFrequency(socket);
        console.log('User disconnected:', socket.id);
    });

    // Leave frequency function
    function leaveFrequency(socket) {
        if (socket.currentFrequency) {
            const frequency = socket.currentFrequency;
            const users = activeFrequencies.get(frequency);
            
            if (users) {
                users.delete(socket.id);
                socket.to(frequency).emit('user-left', socket.id);
                
                // Remove frequency if empty
                if (users.size === 0) {
                    activeFrequencies.delete(frequency);
                }
            }
            
            socket.leave(frequency);
            socket.currentFrequency = null;
        }
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});