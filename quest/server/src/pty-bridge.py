# The built-in terminal's process (live Local, L7), one per terminal: the
# app runs `python3 -I pty-bridge.py <folder> <cols> <rows>`. It starts the
# Learner's own shell on a pseudo-terminal in <folder> and passes bytes both
# ways. Standard library only; it keeps nothing and writes no file.
#
#   stdin   frames from the app: one type byte, a 4-byte big-endian length,
#           then the payload. b"d": bytes typed in the terminal. b"r": a new
#           size, b"<cols> <rows>".
#   stdout  what the terminal shows, as the pseudo-terminal gives it.
#
# It ends with the shell's exit status when the shell ends, and hangs the
# shell up when stdin closes (the app stopped or closed the terminal).
import errno
import fcntl
import os
import pty
import select
import signal
import struct
import sys
import termios

HEADER = 5
READ = 65536


def set_size(fd, cols, rows):
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))


def write_all(fd, data):
    view = memoryview(data)
    while view:
        view = view[os.write(fd, view):]


def start_shell(folder, cols, rows):
    shell = os.environ.get("SHELL") or "/bin/sh"
    env = dict(os.environ, TERM="xterm-256color", COLORTERM="truecolor")
    pid, master = pty.fork()
    if pid == 0:
        try:
            # The child's stdin is the terminal's own side: sized before the
            # shell draws anything.
            set_size(0, cols, rows)
            os.chdir(folder)
            os.execvpe(shell, [shell, "-l"], env)
        except OSError as error:
            os.write(2, f"The terminal could not start {shell}: {error.strerror}\r\n".encode())
        os._exit(127)
    return pid, master


def frames(buffer):
    """The whole frames at the front of buffer, and what is left."""
    out = []
    while len(buffer) >= HEADER:
        (length,) = struct.unpack(">I", buffer[1:HEADER])
        if len(buffer) < HEADER + length:
            break
        out.append((buffer[0:1], buffer[HEADER:HEADER + length]))
        buffer = buffer[HEADER + length:]
    return out, buffer


def hang_up(pid):
    try:
        os.killpg(pid, signal.SIGHUP)
    except (ProcessLookupError, PermissionError):
        # Gone already. The group is the bridge's own child's, so EPERM only
        # means it has exited unreaped: macOS answers so for a zombie's group.
        pass


def main():
    folder, cols, rows = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    pid, master = start_shell(folder, cols, rows)
    pending = b""
    reading = True
    try:
        while True:
            ready, _, _ = select.select([master, 0] if reading else [master], [], [])
            if master in ready:
                try:
                    shown = os.read(master, READ)
                except OSError as error:
                    if error.errno != errno.EIO:
                        raise
                    shown = b""
                if not shown:
                    break
                write_all(1, shown)
            if reading and 0 in ready:
                typed = os.read(0, READ)
                if not typed:
                    reading = False
                    hang_up(pid)
                    continue
                parsed, pending = frames(pending + typed)
                for kind, payload in parsed:
                    if kind == b"d":
                        write_all(master, payload)
                    elif kind == b"r":
                        new_cols, new_rows = payload.split()
                        set_size(master, int(new_cols), int(new_rows))
    except BrokenPipeError:
        hang_up(pid)
    _, status = os.waitpid(pid, 0)
    code = os.waitstatus_to_exitcode(status)
    sys.exit(128 - code if code < 0 else code)


if __name__ == "__main__":
    main()
