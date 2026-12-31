#!/usr/bin/env node
import { spawn } from 'child_process';
import net from 'net';

const SERVER_PORT = 3001;
const CLIENT_PORT = 5173;

console.log('\n🏥 \x1b[36mMediGuide AI\x1b[0m — Starting Local Development Environment...\n');

// Helper to check if a port is in use
function checkPortInUse(port) {
  return new Promise((resolve) => {
    const tester = net.createServer()
      .once('error', (err) => {
        if (err.code === 'EADDRINUSE') resolve(true);
        else resolve(false);
      })
      .once('listening', () => {
        tester.once('close', () => resolve(false)).close();
      })
      .listen(port);
  });
}

const children = [];

function cleanupAndExit(code = 0) {
  console.log('\n\x1b[33m🛑 Gracefully shutting down MediGuide AI development servers...\x1b[0m');
  for (const child of children) {
    if (child && !child.killed) {
      try {
        // Kill process tree
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        try {
          child.kill('SIGTERM');
        } catch {}
      }
    }
  }
  setTimeout(() => process.exit(code), 500);
}

process.on('SIGINT', () => cleanupAndExit(0));
process.on('SIGTERM', () => cleanupAndExit(0));
process.on('exit', () => cleanupAndExit(0));

function spawnService(name, command, args, color) {
  const child = spawn(command, args, {
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: false,
    detached: true,
    env: { ...process.env, FORCE_COLOR: '1' }
  });

  children.push(child);

  child.stdout.on('data', (data) => {
    const lines = data.toString().split('\n');
    for (const line of lines) {
      if (line.trim()) {
        console.log(`${color}[${name}]\x1b[0m ${line}`);
      }
    }
  });

  child.stderr.on('data', (data) => {
    const lines = data.toString().split('\n');
    for (const line of lines) {
      if (line.trim()) {
        console.error(`${color}[${name}]\x1b[0m \x1b[31m${line}\x1b[0m`);
      }
    }
  });

  child.on('error', (err) => {
    console.error(`\x1b[31m[${name}] Failed to start: ${err.message}\x1b[0m`);
  });

  child.on('close', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`\x1b[31m[${name}] Process exited with error code ${code}\x1b[0m`);
    }
  });

  return child;
}

async function main() {
  const serverInUse = await checkPortInUse(SERVER_PORT);
  if (serverInUse) {
    console.log(`\x1b[33m⚠️ Port ${SERVER_PORT} is already in use (possibly an active backend instance).\x1b[0m`);
  }

  const clientInUse = await checkPortInUse(CLIENT_PORT);
  if (clientInUse) {
    console.log(`\x1b[33m⚠️ Port ${CLIENT_PORT} is already in use (possibly an active client instance).\x1b[0m`);
  }

  // 1. Start backend server
  spawnService('server', 'npm', ['--workspace=server', 'run', 'dev'], '\x1b[35m');

  // 2. Start frontend client
  spawnService('client', 'npm', ['--workspace=client', 'run', 'dev'], '\x1b[32m');

  console.log(`\x1b[32m✔ Orchestrator running. Frontend: http://localhost:${CLIENT_PORT} | Backend: http://localhost:${SERVER_PORT}\x1b[0m`);
  console.log('\x1b[90mPress Ctrl+C to stop all servers cleanly.\x1b[0m\n');
}

main().catch((err) => {
  console.error('\x1b[31mFatal error starting dev environment:\x1b[0m', err);
  cleanupAndExit(1);
});
