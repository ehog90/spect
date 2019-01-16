const node_ssh = require("node-ssh");
const ssh = new node_ssh();
const readline = require("readline");
const Writable = require("stream").Writable;

var mutableStdout = new Writable({
  write: function(chunk, encoding, callback) {
    if (!this.muted) process.stdout.write(chunk, encoding);
    callback();
  }
});

mutableStdout.muted = false;

const rl = readline.createInterface({
  input: process.stdin,
  output: mutableStdout,
  terminal: true
});

rl.question("Enter password: ", async (password) => {
  rl.close();
  try {
    await ssh.connect({
      host: "192.168.0.22",
      username: "regor",
      port: 22,
      password
    });
    console.log("\nTerminal access granted");
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
  let isInError = false;
  if (!isInError) {
    console.log("Executing deployment...");
    const npmResult = await ssh.execCommand("./regospect-ui.sh", {
      cwd: "/regor/git"
    });
    console.log(npmResult.stdout);
    console.log("Deplozment done.");
    process.exit(0);
  } else {
    process.exit(1);
  }
});

mutableStdout.muted = true;
