const localtunnel = require('localtunnel');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = 8080;

async function startSharing() {
    console.log('🚀 Starting Railway Dashboard Sharing System...');

    // 1. Start the local server
    console.log('📦 Starting local server on port ' + PORT + '...');
    const server = spawn('node', ['server.js'], {
        cwd: __dirname,
        stdio: 'inherit'
    });

    // 2. Start the tunnel
    try {
        console.log('🌐 Establishing public tunnel...');
        const tunnel = await localtunnel({ port: PORT });

        console.log('\n========================================');
        console.log('✨ DASHBOARD IS NOW PUBLICLY ACCESSIBLE! ✨');
        console.log('========================================');
        console.log(`🔗 Public Link:  ${tunnel.url}`);
        console.log('========================================\n');

        // 3. Update the QR Code HTML file with the new URL
        const qrPath = path.join(__dirname, 'qr-code.html');
        let qrContent = fs.readFileSync(qrPath, 'utf8');
        
        // Replace the old URL with the new one in multiple places
        const urlToReplace = /https:\/\/[\w.-]+serveousercontent\.com|https:\/\/[\w.-]+localtunnel\.me/g;
        qrContent = qrContent.replace(urlToReplace, tunnel.url);
        qrContent = qrContent.replace(/const dashboardURL = '.*';/, `const dashboardURL = '${tunnel.url}';`);

        fs.writeFileSync(qrPath, qrContent);
        console.log('✅ QR Code page updated with the live link.');
        console.log('📂 Open "qr-code.html" to scan and share on any device!');
        console.log('\nPress Ctrl+C to stop sharing (this will close the public link).');

        tunnel.on('close', () => {
            console.log('Tunnel closed.');
        });

    } catch (err) {
        console.error('❌ Error establishing tunnel:', err);
    }
}

startSharing();
