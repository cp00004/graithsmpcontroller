const MinecraftServerController = require('./index');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

// Determine server path (default or from config)
const defaultServerPath = path.join(__dirname, '..', 'server');
const serverPath = fs.existsSync(defaultServerPath) ? defaultServerPath : process.argv[2] || defaultServerPath;

const controller = new MinecraftServerController(serverPath);

// Set up readline for interactive mode
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log(`=== Minecraft Server Controller ===`);
console.log(`Server path: ${serverPath}`);
console.log('');

async function main() {
  console.log('Server is not running. Use "start" to begin.');
  
  rl.setPrompt('graith> ');
  rl.prompt();

  rl.on('line', (input) => {
    const command = input.trim().toLowerCase();
    
    switch (command) {
      case 'start':
        controller.start();
        break;
      case 'stop':
        controller.stop();
        break;
      case 'status':
        console.log(`Server running: ${controller.isServerRunning()}`);
        break;
      case 'logs':
        console.log(controller.getLogs(20));
        break;
      case 'world load':
        // Get the world path from the next input line or command arguments
        // For simplicity, we'll prompt for the path
        rl.question('Enter path to world folder or zip file: ', (worldPath) => {
          console.log(`Loading world from: ${worldPath}`);
          controller.loadWorld(worldPath).then(success => {
            if (success) {
              console.log('World loaded successfully!');
            }
            rl.prompt();
          });
        });
        break;
      case 'world name':
        rl.question('Enter world name: ', (name) => {
          controller.worldName = name;
          console.log(`World name set to: ${name}`);
          rl.prompt();
        });
        break;
      case 'world list':
        const worldsDir = path.join(controller.serverPath, 'worlds');
        if (fs.existsSync(worldsDir)) {
          const worlds = fs.readdirSync(worldsDir).filter(f => fs.statSync(path.join(worldsDir, f)).isDirectory());
          console.log('Available worlds:', worlds.length > 0 ? worlds.join(', ') : 'No worlds found');
        } else {
          console.log('No worlds directory found');
        }
        break;
      case 'help':
        console.log('Available commands:');
        console.log('  start   - Start the server');
        console.log('  stop    - Stop the server');
        console.log('  status  - Check server status');
        console.log('  logs    - View recent logs');
        console.log('  world load <path> - Load a world from folder or zip');
        console.log('  world name <name> - Set world name');
        console.log('  world list  - List available worlds');
        console.log('  exit    - Quit the application');
        break;
      case 'exit':
        rl.close();
        process.exit(0);
        break;
      default:
        if (command.startsWith('cmd ')) {
          const actualCmd = command.slice(4);
          controller.executeCommand(actualCmd);
        } else if (command.startsWith('world ')) {
          // Handle world commands that need additional input
          // Already handled above
        } else {
          console.log(`Unknown command: ${command}. Type "help" for available commands.`);
        }
    }
    
    rl.prompt();
  }).on('close', () => {
    console.log('\nGoodbye!');
    process.exit(0);
  });
}

main();