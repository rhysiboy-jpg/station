# Makes clouds-a.jpg and clouds-b.jpg (#285): Earth's cloud as a year-round average of the world's
# real weather, twice over with different noise. The globe's shader drifts each with the winds and
# fades between them, so clouds form, move and clear while the patterns stay where they belong.
# Run from this folder: python3 clouds.py (needs numpy and Pillow; reads water.png).
#
# A climate map says how much of each place is cloudy, from satellite averages but lighter, so
# the ground still shows. Noise of the right kind fills it:
# - weather systems: swirling cloud, stretched east to west, in the stormy belts at 40 to 60 degrees
#   and the equatorial band (the Intertropical Convergence Zone);
# - trade cumulus: small scattered puffs over the subtropical oceans;
# - low cloud sheets off California, Peru and Namibia, where cold currents meet the trade winds;
# - cloud streets over the Gulf Stream, off the US east coast;
# - monsoon cloud over India and Southeast Asia, and clear skies over the great deserts.
# The map is equirectangular: longitude -180 to 180 across, latitude 90 to -90 down.
import numpy as np
from PIL import Image

W, H = 2048, 1024
rng = np.random.default_rng(7)
lon = (np.arange(W) + 0.5) / W * 360 - 180
lat = 90 - (np.arange(H) + 0.5) / H * 180
LON, LAT = np.meshgrid(lon, lat)
lam, phi = np.radians(LON), np.radians(LAT)
P = np.stack([np.cos(phi) * np.cos(lam), np.cos(phi) * np.sin(lam), np.sin(phi)], -1).astype(np.float32)
water = np.asarray(Image.open("water.png").convert("L").resize((W, H), Image.BILINEAR)).astype(np.float32) / 255

N = 64
grids = [rng.random((N, N, N)).astype(np.float32) for _ in range(2)]
grid = grids[0]


def vnoise(p):
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * grid[(i[..., 0] + dx) % N, (i[..., 1] + dy) % N, (i[..., 2] + dz) % N]
    return out


def fbm(p, octaves=6, scale=3.0):
    total, amp, norm = 0, 0.5, 0
    for o in range(octaves):
        total = total + amp * vnoise(p * scale + o * 17.3)
        norm += amp
        amp *= 0.5
        scale *= 2.03
    return total / norm


def uniform(n):
    """Spread a noise field evenly over 0 to 1, so a threshold of 1 - t covers about t of it."""
    ranks = np.argsort(np.argsort(n.ravel()))
    return (ranks / (n.size - 1)).reshape(n.shape).astype(np.float32)


def box(lat0, lat1, lon0, lon1, edge=6.0):
    """1 inside a latitude and longitude box, fading over `edge` degrees outside it."""
    a = np.clip(np.minimum(LAT - lat0, lat1 - LAT) / edge + 1, 0, 1)
    b = np.clip(np.minimum(LON - lon0, lon1 - LON) / edge + 1, 0, 1)
    return (a * b) ** 2


def ragged(mask, roughness=0.6, seed=0.0):
    """A region's mask with a ragged, natural edge instead of a straight one."""
    edge = fbm(P + 40.0 + seed, 4, 8.0) - 0.5
    return np.clip(mask * 1.4 + edge * roughness * 2 - 0.2, 0, 1)


def bump(centre, width):
    return np.exp(-(((LAT - centre) / width) ** 2))


def cover(u, amount, softness=0.12):
    """Cloud where the even noise u is above 1 - amount: about `amount` of it covered, with soft edges."""
    return np.clip((u - (1 - amount) + softness) / (2 * softness), 0, 1) ** 1.5


# How cloudy each place is, as a year-round average (lighter than the real one, so the ground shows).
L = np.abs(LAT)
amount = 0.22 + 0.30 * bump(6, 7) + 0.36 * np.exp(-(((L - 52) / 11) ** 2)) - 0.12 * np.exp(-(((L - 25) / 8) ** 2))
amount += 0.18 * bump(-57, 7)  # the Southern Ocean, the cloudiest place on Earth
amount += 0.20 * box(-10, 8, -75, -50) * (1 - water)  # the Amazon
amount += 0.18 * box(-6, 6, 10, 30) * (1 - water)  # the Congo
amount += 0.22 * box(-8, 10, 95, 150)  # the Maritime Continent
amount += 0.20 * box(10, 28, 72, 110)  # the monsoon over India and Southeast Asia
amount -= 0.40 * box(15, 33, -15, 32)  # the Sahara
amount -= 0.35 * box(14, 32, 36, 60)  # Arabia
amount -= 0.30 * box(-32, -19, 118, 145)  # Australia's interior
amount -= 0.25 * box(-28, -18, 13, 26)  # the Kalahari and the Namib
amount -= 0.25 * box(22, 36, -117, -102)  # the deserts of the US Southwest and Mexico
amount -= 0.20 * box(37, 47, 88, 112)  # the Gobi
amount -= 0.15 * box(-30, -15, -75, -68)  # the Atacama
amount = np.clip(amount, 0.02, 0.9)

def realisation():
    """One map of cloud over the climate, from the noise grid in use."""
    # Weather systems: warped, swirling noise stretched east to west.
    warp = np.stack([fbm(P + 3.1, 4, 2.0), fbm(P + 7.7, 4, 2.0), fbm(P + 1.9, 4, 2.0)], -1)
    Q = P * np.array([1, 1, 2.2], np.float32)
    systems = uniform(fbm(Q + (warp - 0.5) * 2.2, 7, 5.0))
    fine = fbm(Q + (warp - 0.5) * 0.8, 5, 30.0)
    clouds = cover(systems, amount) * (0.45 + 0.9 * fine)

    # Trade cumulus: small puffs over the subtropical oceans.
    trades = water * ragged(np.exp(-(((L - 17) / 9) ** 2)), 0.5, 1.0)
    puffs = uniform(fbm(P + 11.0, 4, 38.0))
    clouds = np.maximum(clouds, cover(puffs, 0.3, 0.12) * trades * (0.25 + 0.5 * fine))

    # Low cloud sheets off the west coasts, where cold currents meet the trade winds: smooth and nearly
    # whole, broken into small cells.
    decks = water * ragged(np.maximum.reduce([box(20, 32, -132, -119, 9), box(-24, -8, -88, -76, 9), box(-24, -8, -6, 11, 9)]), 0.7, 2.0)
    cells = uniform(fbm(P + 23.0, 4, 45.0))
    clouds = np.maximum(clouds, cover(cells, 0.75, 0.25) * decks * (0.45 + 0.5 * fine))

    # Cloud streets over the Gulf Stream: lines along the north-westerly wind as cold air crosses warm water.
    gulf = water * ragged(box(33, 42, -74, -55, 7), 0.6, 3.0)
    across = LAT * 0.7 + LON * 0.7  # across the wind, which blows from the north-west
    streets = 0.5 + 0.5 * np.sin(across * 2 * np.pi / 0.9 + fbm(P + 5.0, 3, 25.0) * 9)
    broken = cover(uniform(fbm(Q + 9.0, 4, 30.0)), 0.55, 0.3)  # streets come and go along their length
    clouds = np.maximum(clouds, gulf * streets**2 * broken * (0.4 + 0.4 * fine))

    return np.clip(clouds, 0, 1)


for name, g in zip("ab", grids):
    grid = g
    clouds = realisation()
    Image.fromarray((clouds * 255).astype(np.uint8), "L").save(f"clouds-{name}.jpg", quality=85)
    print(name, "coverage", round(float(clouds.mean()), 3))
