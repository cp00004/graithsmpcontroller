const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const unzipper = require('unzipper');

class MinecraftServerController {
  constructor(serverPath) {
    this.serverPath = serverPath;
    this.serverProcess = null;
    this.logs = [];
    this.isRunning = false;
    this.worldName = 'world';
  }

  /**
   * Start the Minecraft server
   */
  start() {
    if (this.isRunning) {
      console.log('Server is already running!');
      return;
    }

    // Ensure world directory exists
    const worldDir = path.join(this.serverPath, 'worlds', this.worldName);
    if (!fs.existsSync(worldDir)) {
      fs.mkdirSync(worldDir, { recursive: true });
      console.log(`Created world directory: ${worldDir}`);
    }

    const serverJar = path.join(this.serverPath, 'server.jar');
    if (!fs.existsSync(serverJar)) {
      console.error('server.jar not found in:', this.serverPath);
      return;
    }

    console.log(`Starting Minecraft server with world: ${this.worldName}`);

    this.serverProcess = spawn('java', [
      '-Xmx1024M',
      '-Xms1024M',
      '-jar', serverJar,
      'nogui'
    ], {
      cwd: this.serverPath,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, ...{ _JAVA_OPTIONS: '-Xmx1024M -Xms1024M' } }
    });

    this.isRunning = true;
    this.logs = [];

    this.serverProcess.stdout.on('data', (data) => {
      const output = data.toString();
      this.logs.push(output);
      console.log('SERVER:', output.trim());
    });

    this.serverProcess.stderr.on('data', (data) => {
      const output = data.toString();
      this.logs.push(output);
      console.error('SERVER ERROR:', output.trim());
    });

    this.serverProcess.on('close', (code) => {
      this.isRunning = false;
      console.log(`Server exited with code ${code}`);
    });
  }

  /**
   * Stop the Minecraft server
   */
  stop() {
    if (!this.serverProcess) {
      console.log('No server process running!');
      return;
    }

    console.log('Stopping Minecraft server...');
    this.serverProcess.kill('SIGTERM');
  }

  /**
   * Execute a command in the server console
   * @param {string} command - Command to execute
   */
  executeCommand(command) {
    if (!this.serverProcess || !this.isRunning) {
      console.log('Server is not running!');
      return;
    }

    console.log(`Executing: ${command}`);
    this.serverProcess.stdin.write(command + '\n');
  }

  /**
   * Get the server logs
   * @param {number} limit - Number of log lines to return
   * @returns {string} - Log contents
   */
  getLogs(limit = 50) {
    return this.logs.slice(-limit).join('\n');
  }

  /**
   * Check if server is running
   * @returns {boolean} - Whether server is running
   */
  isServerRunning() {
    if (!this.serverProcess) return false;
    return this.isRunning && !this.serverProcess.killed;
  }

  /**
   * Load a world from a folder or zip file
   * @param {string} worldPath - Path to world folder or zip file
   * @param {string} [worldName] - Optional world name
   * @returns {Promise<boolean>} - Whether world was loaded successfully
   */
  loadWorld(worldPath, worldName) {
    // Resolve world name if provided
    if (worldName) {
      this.worldName = worldName;
    }

    const resolvedPath = path.resolve(worldPath);

    // Check if it's a zip file
    if (resolvedPath.endsWith('.zip') || resolvedPath.endsWith('.jar')) {
      return this._loadWorldFromZip(resolvedPath);
    }

    // Check if it's a folder
    if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isDirectory()) {
      return this._loadWorldFromFolder(resolvedPath);
    }

    console.error('World path not found:', resolvedPath);
    return false;
  }

  /**
   * Load a world from a zip file
   * @param {string} zipPath - Path to zip file
   * @returns {Promise<boolean>} - Whether world was loaded successfully
   * @private
   */
  _loadWorldFromZip(zipPath) {
    const extractDir = path.join(this.serverPath, 'worlds', path.basename(zipPath, '.zip'));

    // Create extraction directory
    if (!fs.existsSync(path.dirname(extractDir))) {
      fs.mkdirSync(path.dirname(extractDir), { recursive: true });
    }

    console.log(`Extracting world from ${zipPath} to ${extractDir}...`);

    return new Promise((resolve, reject) => {
      const extract = unzipper.extract({
        force: true
      });

      // Handle finish event
      extract.on('finish', () => {
        console.log('World extraction complete!');
        this.worldName = path.basename(zipPath, '.zip');
        resolve(true);
      });

      // Handle errors
      extract.on('error', (err) => {
        console.error('Error extracting world:', err);
        reject(err);
      });

      // Read and extract the zip file
      fs.createReadStream(zipPath)
        .pipe(extract);
    });
  }

  /**
   * Load a world from a folder
   * @param {string} folderPath - Path to world folder
   * @returns {boolean} - Whether world was loaded successfully
   * @private
   */
  _loadWorldFromFolder(folderPath) {
    // Determine world name from folder name or use 'world'
    const folderName = path.basename(folderPath);
    this.worldName = folderName !== 'world' ? folderName : 'world';

    // Copy world folder to server's worlds directory
    const destDir = path.join(this.serverPath, 'worlds', this.worldName);

    // Remove existing world if present
    if (fs.existsSync(destDir)) {
      this._removeDir(destDir);
    }

    // Copy the world folder
    this._copyDir(folderPath, destDir);

    console.log(`World loaded from folder: ${folderName} -> ${this.worldName}`);

    // Update server.properties if it exists
    this._updateServerProperties();

    return true;
  }

  /**
   * Recursively copy a directory
   * @param {string} src - Source directory
   * @param {string} dest - Destination directory
   * @private
   */
  _copyDir(src, dest) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }

    const entries = fs.readdirSync(src, { withFileTypes: true });

    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);

      if (entry.isDirectory()) {
        this._copyDir(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  /**
   * Recursively remove a directory
   * @param {string} dir - Directory to remove
   * @private
   */
  _removeDir(dir) {
    if (!fs.existsSync(dir)) return;

    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        this._removeDir(fullPath);
      } else {
        fs.unlinkSync(fullPath);
      }
    }

    fs.rmdirSync(dir);
  }

  /**
   * Update server.properties with the current world name
   * @private
   */
  _updateServerProperties() {
    const propsPath = path.join(this.serverPath, 'server.properties');

    if (!fs.existsSync(propsPath)) {
      console.log('No server.properties found, creating default...');
      return;
    }

    let content = fs.readFileSync(propsPath, 'utf-8');

    // Update level-name property
    const regex = /level-name=\w+/;
    const replacement = `level-name=${this.worldName}`;
    content = content.replace(regex, replacement);

    fs.writeFileSync(propsPath, content);
    console.log(`Updated server.properties: level-name=${this.worldName}`);
  }
}

module.exports = MinecraftServerController;