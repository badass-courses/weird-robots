# pca9685.py — Minimal MicroPython PCA9685 driver (50 Hz, microsecond API)
import time

class PCA9685:
    def __init__(self, i2c, addr=0x40, freq=50):
        self.i2c, self.addr, self.period_us = i2c, addr, 1_000_000 / freq
        self._w(0x00, 0x10)  # Sleep to set prescale
        self._w(0xFE, int(round(25_000_000 / (4096 * freq))) - 1)
        self._w(0x00, 0x20)  # Wake + auto-increment
        time.sleep_ms(5)
        self._w(0x00, 0xA0)  # Restart

    def _w(self, reg, val):
        self.i2c.writeto_mem(self.addr, reg, bytes((val & 0xFF,)))

    def write_us(self, ch, us):
        ticks = max(0, min(4095, int(us * 4096 / self.period_us)))
        self.i2c.writeto_mem(self.addr, 0x06 + 4 * ch, bytes((0, 0, ticks & 0xFF, (ticks >> 8) & 0x0F)))

    def release(self, ch):
        self.i2c.writeto_mem(self.addr, 0x06 + 4 * ch, bytes((0, 0, 0, 0x10)))  # FULL_OFF (duty=0)

    def release_all(self):
        for ch in range(16):
            self.release(ch)
