const os = require('node:os');

// Node 26 can surface uv_os_get_passwd ENOMEM on this Windows host. Capacitor's
// terminal helper only needs a shell/home descriptor, so provide the current
// process values for build tooling without changing application runtime code.
os.userInfo = () => ({
  uid: -1,
  gid: -1,
  username: process.env.USERNAME || 'developer',
  homedir: process.env.USERPROFILE || process.cwd(),
  shell: process.env.COMSPEC || 'powershell.exe',
});
