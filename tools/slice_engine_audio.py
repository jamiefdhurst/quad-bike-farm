"""Cut engine recordings into single firing pulses for the recorded engine sound.

Reads mono 16-bit WAVs of the source recordings (see ASSETS.md for where they
come from), finds each firing pulse, and writes:

  public/audio/<bank>.wav   the segments that are used, back to back
                            (then run tools/wav_to_flac.py <bank>: it moves this to source/audio and ships a FLAC)
  public/audio/<bank>.json  where every pulse ("grain") starts and ends, its
                            pulse rate, and what kind it is
                            (then run node tools/engine-bank-model.mjs <bank>: it adds the
                            pulse model's resonances and burst, which this file is written without)

There are four banks: engine-bank (four-stroke quads), engine-bank-2t
(two-stroke), engine-bank-50 (the kids' 50cc) and engine-bank-tractor (the diesel tractor). A grain's "rpm" is 120 / pulse period whatever the engine type,
which is the rpm a four-stroke would be doing; the runtime picks grains by the
same measure, so two-strokes match up without special cases.

At runtime each pulse from the engine model plays one recorded pulse
(src/audio/engineWorklet.js), so the lumpiness, misfires and starter rhythm
of the engine model come through with real recorded sound.

Usage (needs numpy, and matplotlib for --plot):

  afconvert -f WAVE -d LEI16@44100 -c 1 379915.mp3 quad.wav     # or ffmpeg
  afconvert -f WAVE -d LEI16@44100 -c 1 419091.mp3 rev.wav
  afconvert ... 419088.mp3 atv.wav;  afconvert ... 637151.mp3 quarry.wav
  afconvert ... 361407.mp3 crf.wav
  python3 tools/slice_engine_audio.py engine-bank quad=quad.wav rev=rev.wav atv=atv.wav quarry=quarry.wav crf=crf.wav [--plot out.png]

  afconvert ... 450034.mp3 mx.wav;  afconvert ... 148868.mp3 crm.wav
  afconvert ... 675214.mp3 db.wav
  python3 tools/slice_engine_audio.py engine-bank-2t mx=mx.wav crm=crm.wav db=db.wav quad=quad.wav

  afconvert ... 140384.mp3 gil.wav
  python3 tools/slice_engine_audio.py engine-bank-50 gil=gil.wav quad=quad.wav

  afconvert ... 637890.mp3 t0.wav;  afconvert ... 637891.mp3 t1.wav
  python3 tools/slice_engine_audio.py engine-bank-tractor t0=t0.wav t1=t1.wav
  python3 tools/slice_engine_audio.py engine-bank-tractor-eq t0=t0.wav t1=t1.wav

  afconvert ... 510231.mp3 ten.wav;  afconvert ... 450136.mp3 honda.wav
  python3 tools/slice_engine_audio.py engine-bank-green ten=ten.wav honda=honda.wav quad=quad.wav

  The girls' cars, your car and the Tor, from Freesound's previews (each made mono with afconvert as above, named by its number;
  picked on the review page, #857):
  afconvert ... 511685.mp3 st.wav   # the won't-start car, for both girls' starters
  python3 tools/slice_engine_audio.py engine-bank-finch src=577503.wav st=st.wav off=505816.wav
  python3 tools/slice_engine_audio.py engine-bank-griffin src=874840.wav st=st.wav off=505816.wav
  python3 tools/slice_engine_audio.py engine-bank-vauclair src=628539.wav jumpy=500193.wav off=395586.wav
  python3 tools/slice_engine_audio.py engine-bank-tor src=675232.wav ford=521857.wav crank=438033.wav jeep=438105.wav

  A trial bank, to hear a recording before it is chosen (#857): its BANKS entry as JSON (lists for the tuples), written to a
  folder of its own instead of public/audio (tools/engine-review/candidates.mjs writes these):
  python3 tools/slice_engine_audio.py --trial cand.json --out .scratch/shop/cars/banks/finch-123456 src=123456.wav

  A new check on a bank whose sources aren't to hand: runs every check on its kept WAV (source/audio/) and rewrites only the
  'ok' flags in its JSON, as a re-slice would leave them (#852):
  python3 tools/slice_engine_audio.py --recheck engine-bank-atc
"""

import argparse
import json
import os
import wave

import numpy as np

SR = 44100
# Every bank is scaled so its idle pulses sit at this loudness, so quads using
# different banks are equally loud at idle.
TARGET_IDLE_RMS = 0.2
ENV_RATE = 4000  # envelope sample rate, Hz
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Which parts of which recording each bank uses. Times in seconds.
#   segments: (kind, source, start, end, (shortest, longest pulse period in s))
#   oneshots: (name, source, start, end)
#   level: (kind, other kind) whose median loudness is matched, so the second
#          machine sits at the same level as the first where they meet.
BANKS = {
    'engine-bank': {
        # Idle from the quad (red) or the ATV rev recording (blue). Revs come from two
        # recordings of real quads being ridden, so they carry the sound of an engine
        # working through a CVT: the same ATV as the blue idle driving away, and a
        # second ATV riding round a quarry. Both run about 2,500 to 5,500 rpm under
        # load, which is where a utility quad lives.
        'segments': [
            ('idle', 'quad', 1.60, 7.30, (0.06, 0.12)),
            ('idle', 'quad', 8.80, 12.0, (0.06, 0.12)),
            ('idle', 'quad', 17.0, 19.9, (0.06, 0.12)),
            ('idle2', 'rev', 0.10, 1.95, (0.06, 0.09)),  # the ATV rev recording's idle (blue quad)
            ('accel', 'atv', 0.3, 4.0, (0.034, 0.05)),
            ('accel', 'atv', 4.0, 8.1, (0.024, 0.034)),
            ('decel', 'atv', 8.2, 10.9, (0.025, 0.04)),
            ('accel', 'quarry', 14.4, 17.3, (0.021, 0.037)),
            ('accel', 'quarry', 19.2, 23.2, (0.023, 0.028)),
            ('accel', 'quarry', 41.7, 43.8, (0.028, 0.042)),
            ('accel', 'quarry', 55.2, 57.8, (0.023, 0.036)),
            ('accel', 'quarry', 83.0, 87.5, (0.023, 0.031)),
            ('accel', 'quarry', 101.7, 104.0, (0.022, 0.028)),  # starts once it's back in earshot
            ('accel', 'quarry', 112.9, 114.9, (0.034, 0.054)),
            ('accel', 'quarry', 116.1, 117.9, (0.025, 0.031)),
            ('decel', 'quarry', 76.4, 79.5, (0.024, 0.042)),
            ('decel', 'quarry', 104.0, 108.3, (0.025, 0.04)),
            # A third idle, for the green quad: a Honda CRF250 four-stroke single ticking over.
            ('idle3', 'crf', 4.0, 16.2, (0.045, 0.07)),
        ],
        'oneshots': [
            # The starter's own chug isn't regular enough to cut per compression stroke, so
            # cranking is an engage sound followed by a loop between two quiet points.
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),  # the run-down once the ignition is cut
        ],
        # (base kind, other kind, other source): the other source is scaled so its
        # idle matches the base idle's loudness.
        'level': [('idle', 'idle2', 'rev'), ('idle', 'idle3', 'crf')],
        # Both ATVs move about in front of the microphone, so their loudness follows
        # distance more than the engine. Flatten that out and give them a level that
        # rises with rpm instead, about as steeply as a close recording does.
        'flatten': {'sources': ('atv', 'quarry'), 'rms3000': 0.3, 'slope': 1.2, 'headroom': 4},
        # Reject pulses longer or shorter than the segment's period limits allow: the
        # quarry recording is noisy enough for the tracker to slip now and then.
        'periodCheck': True,
    },
    'engine-bank-2t': {
        # Idle from a two-stroke motocross bike (its later idle skips beats, so only
        # the steady stretches are used). Revs from a Honda CRM250 pulling away and
        # backing off, and a second two-stroke dirt bike for the top end (up to about
        # 9,000 rpm). Period limits are tight per section so the tracker can't lock
        # onto double or half the firing rate. Starter and shutdown borrow the quad
        # recordings: the game has an electric start.
        'segments': [
            ('idle', 'mx', 24.0, 30.3, (0.022, 0.045)),
            ('idle', 'mx', 32.0, 40.5, (0.022, 0.045)),
            ('idle2', 'crm', 0.1, 1.9, (0.02, 0.045)),
            ('accel', 'crm', 5.5, 9.0, (0.0105, 0.021)),
            ('accel', 'crm', 9.5, 10.6, (0.0105, 0.0135)),
            ('decel', 'crm', 12.7, 14.0, (0.0095, 0.0135)),
            ('decel', 'crm', 14.5, 16.5, (0.0105, 0.018)),
            ('accel', 'db', 2.7, 4.6, (0.011, 0.023)),
            ('accel', 'db', 6.8, 9.6, (0.0085, 0.013)),
            ('accel', 'db', 9.8, 11.0, (0.0062, 0.009)),
            ('accel', 'db', 15.9, 17.2, (0.0068, 0.0085)),
            ('accel', 'db', 19.0, 21.0, (0.0075, 0.0095)),
            ('decel', 'db', 21.5, 25.5, (0.0075, 0.0115)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),
        ],
        # The second dirt bike has no idle, so its revs are matched to the CRM250's revs.
        'level': [('idle', 'idle2', 'crm'), ('accel', 'accel', 'db', 'crm')],
        # Riding recordings are noisy: be more forgiving cutting rev pulses.
        'revTail': 0.75,
        'revOdd': 0.3,
    },
    'engine-bank-tractor': {
        # The old tractor: kyles's throaty, rattly diesel (Freesound 637890 and 637891), recorded close beside it. The idle is
        # 637891's steady running after its revs (about 1,000 rpm by the pulse-rate measure, with one beat in each cycle
        # stronger). 637890's longer idle has a drone at 256 to 310 Hz that sounded like a heavy noise over the tractor; it is
        # engine-bank-tractor-eq below, EQ'd to sound like this one. The revs are 637890's pulled-away stretches (lower and
        # lumpier; the pulse sound doesn't play them). Starter and shutdown come from the same two recordings.
        'segments': [
            ('idle', 't1', 6.0, 11.0, (0.09, 0.14)),
            ('accel', 't0', 34.0, 44.0, (0.12, 0.24)),
            ('accel', 't0', 46.0, 60.5, (0.12, 0.24)),
            ('decel', 't0', 34.0, 44.0, (0.12, 0.24)),
        ],
        'oneshots': [
            ('starterEngage', 't1', 1.1, 1.4),
            ('crankLoop', 't1', 1.4, 2.9),
            ('shutdown', 't0', 61.4, 63.6),
        ],
        'level': [('idle', 'accel', 't0')],
        # A four-cylinder: four beats in each cycle, one of them stronger. Cut the idle into whole cycles that all start on that
        # strong beat, so every grain is the same shape and length, and let playback read them in recording order.
        'idleCycles': True,
        'idleOdd': 0.06,
        'revTail': 0.9,
        'revOdd': 0.3,
        # The level 637891 played at when it shared the idle with 637890: Jamie picked it at that level, quieter than 637890's.
        'fixedGain': {'t1': 1.042},
    },
    'engine-bank-tractor-eq': {
        # Another old tractor, for later: 637890's 15 s of steady running, EQ'd to 637891's tonal balance (its drone at 256 to
        # 310 Hz down 12 dB, 80 to 120 Hz up 6 to 8). Longer than engine-bank-tractor's idle, so it doesn't loop, but it keeps
        # 637890's rattle. Same sources, revs, starter and shutdown as engine-bank-tractor.
        'segments': [
            ('idle', 't0', 14.8, 30.6, (0.09, 0.16)),
            ('accel', 't0', 34.0, 44.0, (0.12, 0.24)),
            ('accel', 't0', 46.0, 60.5, (0.12, 0.24)),
            ('decel', 't0', 34.0, 44.0, (0.12, 0.24)),
        ],
        'oneshots': [
            ('starterEngage', 't1', 1.1, 1.4),
            ('crankLoop', 't1', 1.4, 2.9),
            ('shutdown', 't0', 61.4, 63.6),
        ],
        'level': [('idle', 'accel', 't0')],
        'eqMatch': {'source': 't0', 'span': (14.8, 30.6), 'like': ('t1', 6.0, 11.0)},
        'idleCycles': True,
        'idleOdd': 0.06,
        'revTail': 0.9,
        'revOdd': 0.3,
        'fixedGain': {'t1': 1.042},
    },
    'engine-bank-50': {
        # The kids' 50cc quad: a Gilera Runner SP50 scooter two-stroke, recorded an inch
        # from its exhaust. Its cold idle on the automatic choke and its warm idle at the
        # end are the idle; the rev blips and the long held high rev are the revs. Starter
        # and shutdown borrow the quad recordings, as the other two-stroke bank does.
        'segments': [
            ('idle', 'gil', 3.2, 9.6, (0.04, 0.07)),
            ('idle', 'gil', 53.6, 57.6, (0.06, 0.1)),
            ('accel', 'gil', 10.0, 14.0, (0.007, 0.02)),
            ('accel', 'gil', 16.0, 20.0, (0.007, 0.02)),
            ('accel', 'gil', 20.0, 26.0, (0.007, 0.016)),
            ('decel', 'gil', 30.0, 35.0, (0.007, 0.02)),
            ('accel', 'gil', 40.5, 52.5, (0.007, 0.012)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),
        ],
        'level': [('idle', 'accel', 'gil')],
        # It fires every other turn at idle, so the beats alternate strong and weak.
        'idleTail': 1.2,
        'idleOdd': 0.4,
        'revTail': 0.75,
        'revOdd': 0.3,
    },
    'engine-bank-moto': {
        # The mini moto: a Derbi GPR 50 two-stroke with a race kit (ahnoj, Freesound 127592), close by as it's ridden off and
        # back. Its idle is the purr between blips once it's back (the engine is off from about 54.5 s). At idle it bangs every
        # other turn, a burst every 63 ms (about 1,900 rpm), so each burst is cut as a whole cycle and split in two
        # (cycleSplit), one slice per turn, read back in order. Revs from the blips and riding off. Starter and shutdown
        # borrow the quad recordings.
        'segments': [
            ('idle', 'der', 32.5, 35.0, (0.055, 0.075)),
            ('idle', 'der', 41.0, 44.0, (0.055, 0.075)),
            ('idle', 'der', 51.0, 54.0, (0.055, 0.075)),
            ('accel', 'der', 17.5, 20.5, (0.01, 0.02)),
            ('accel', 'der', 28.0, 30.5, (0.01, 0.02)),
            ('accel', 'der', 44.0, 47.0, (0.01, 0.02)),
            ('accel', 'der', 48.5, 50.5, (0.01, 0.02)),
            ('decel', 'der', 20.5, 22.5, (0.01, 0.025)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),
        ],
        'level': [('idle', 'idle', 'der')],
        'fixedGain': {'quad': 4.851},  # as in engine-bank-50, which the mini moto used before
        'idleCycles': True,
        'cycleSplit': 2,
        'revTail': 0.75,
        'revOdd': 0.3,
    },
    'engine-bank-atc': {
        # The ATC: a Piaggio Ape idling in a Bangalore street (nikitralala, Freesound 239927). It lumps along with a strong
        # beat every 110 to 116 ms, buried in street noise, so like the moto it's cut into whole lumps split in three. Revs
        # come from a Yamaha DT 125 two-stroke (kristian321, 175964) and an old Vespa PX 200 with a rusted exhaust ridden
        # onboard (druki, 158891). Starter and shutdown borrow the quad recordings.
        'segments': [
            ('idle', 'ape', 2.0, 28.0, (0.1, 0.13)),
            ('idle', 'ape', 30.0, 50.0, (0.1, 0.13)),
            ('accel', 'dt', 15.0, 18.5, (0.01, 0.03)),
            ('accel', 'ves', 48.0, 60.0, (0.012, 0.04)),
            ('decel', 'dt', 18.0, 20.0, (0.01, 0.035)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),
        ],
        'level': [('idle', 'idle', 'ape'), ('idle', 'accel', 'dt'), ('accel', 'accel', 'ves', 'dt')],
        'fixedGain': {'quad': 6.283},  # as in engine-bank-2t, which the ATC used before
        'idleCycles': True,
        'cycleSplit': 3,
        'revTail': 0.75,
        'revOdd': 0.3,
    },
    'engine-bank-plover': {
        # The old bike (the Plover): a 1938 98cc Express SL 102 light motorbike, a slow lumpy two-stroke single (AchimEngels, Freesound 168847, CC0).
        # Its idle fires about 23 to 29 times a second; the steady stretches are 23 to 30 s and 41 to 47 s, and the running at 61 to 97 s. Its two
        # openings of the throttle (49 to 60 s) are the mid revs. The top end borrows a Yamaha DT 125 two-stroke's pulling away and backing off
        # (kristian321, 175964), as the ATC does. The starter borrows the quad recording, though nothing plays it. The run-down is the engine stopped with the decompression lever (96.6 to 98 s). There is no starter motor:
        # the kick is a Honda 125's kickstart (3bagbrew, 574322), one swing, which the worklet plays for each kick (handCrank).
        'segments': [
            ('idle', 'sl', 23.0, 30.0, (0.03, 0.05)),
            ('idle', 'sl', 41.0, 47.0, (0.03, 0.05)),
            ('idle', 'sl', 61.0, 97.0, (0.03, 0.05)),
            ('accel', 'sl', 49.0, 53.0, (0.015, 0.045)),
            ('accel', 'sl', 56.0, 60.0, (0.015, 0.045)),
            ('accel', 'dt', 15.0, 18.5, (0.01, 0.03)),
            ('decel', 'dt', 18.0, 20.0, (0.01, 0.035)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),  # (no starter motor, but every bank carries the quads' so a test can rely on one)
            ('crankLoop', 'quad', 0.365, 1.329),
            ('handCrank', 'kick', 6.55, 7.3),
            ('shutdown', 'sl', 96.6, 98.0),
        ],
        'level': [('idle', 'idle', 'sl'), ('idle', 'accel', 'dt'), ('accel', 'accel', 'dt', 'sl')],
        'fixedGain': {'quad': 6.283},  # as in the other banks
        'periodCheck': True,
        'revTail': 0.75,
        'revOdd': 0.3,
    },
    'engine-bank-green': {
        # The green: a Yamaha Ténéré 250 four-stroke single idling, studio-close (Singular_Estudio, Freesound 510231), about
        # 1,750 rpm. Revs from kyles's Honda ATV pulling away (450136), about 2,400 to 7,000 rpm, which the pulse sound blends
        # into as the revs rise (pulseRevLo / pulseRevHi). Starter and shutdown borrow the quad recording.
        'segments': [
            ('idle', 'ten', 1.0, 15.0, (0.055, 0.085)),
            ('idle', 'ten', 42.0, 52.0, (0.055, 0.085)),
            ('accel', 'honda', 10.0, 14.0, (0.028, 0.06)),
            ('accel', 'honda', 14.0, 21.0, (0.025, 0.036)),
            ('accel', 'honda', 21.0, 30.0, (0.019, 0.03)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),
        ],
        'level': [('idle', 'idle', 'ten'), ('idle', 'accel', 'honda')],
        'fixedGain': {'quad': 1.014},  # as in engine-bank, which the green used before
        'periodCheck': True,
        'revTrack': True,  # its revs are cut along their smoothed rise (follow_track), so the tail check can go
        'revTail': None,
        'revOdd': 0.3,
    },
    'engine-bank-yellow': {
        # The yellow: a Yamaha DT 125 two-stroke (kristian321, Freesound 175964) idling at about 1,900 rpm (4 to 6.3 s) and
        # holding a high idle near 3,300 (6.5 to 14.5 s; its blip after that is left out). Both are idle grains at their own
        # speed, so the pulse sound plays whichever is nearest the revs. Revs from a Honda CR85 ridden flat out onboard
        # (Olympia_94, 704792), about 5,000 to 12,000 rpm, blended in as the revs rise (pulseRevLo / pulseRevHi).
        'segments': [
            ('idle', 'dt', 4.0, 6.3, (0.025, 0.04)),
            ('idle', 'dt', 6.5, 14.5, (0.013, 0.022)),
            ('accel', 'cr', 13.0, 28.0, (0.0055, 0.016)),
            ('accel', 'cr', 31.0, 40.0, (0.0045, 0.0075)),
            ('accel', 'cr', 50.0, 58.0, (0.0045, 0.0075)),
            ('decel', 'cr', 60.0, 70.0, (0.0055, 0.014)),
        ],
        'oneshots': [
            ('starterEngage', 'quad', 0.08, 0.365),
            ('crankLoop', 'quad', 0.365, 1.329),
            ('shutdown', 'quad', 20.22, 21.2),
        ],
        'level': [('idle', 'idle', 'dt'), ('idle', 'accel', 'cr')],
        'fixedGain': {'quad': 6.283},  # as in engine-bank-2t, which the yellow used before
        'periodCheck': True,
        # The DT 125 is recorded in a courtyard and its firings are blurred: be more forgiving cutting its idle.
        'idleTail': 1.0,
        'idleOdd': 0.4,
        'revTail': 0.75,
        'revOdd': 0.3,
    },
    'engine-bank-tor': {
        # The Tor: craigsmith's Model T Ford at a steady idle (Freesound 675232, CC0), picked by ear on the review page (#857). A
        # slow-firing four, measured at 836 rpm by its firing rate (a firing every 36 ms) and wandering 2.4%, cut into whole
        # cycles from its first 30 s, each split into its four firings (pulseSplit). The starter is an old Ford stake bed truck's
        # (D.jones, 521857): a heavy, uneven crank about five compressions a second, the Series' slow 170 rpm; the starting
        # handle's clunk is craigsmith's old car cranked by hand (438033), one swing; the shutdown is craigsmith's old Jeep
        # stopping (438105), which the Tor idled on before.
        'segments': [
            ('idle', 'src', 0.0, 30.0, (0.12200956937799043, 0.1650717703349282)),
        ],
        'oneshots': [
            ('starterEngage', 'ford', 0.05, 0.444),
            ('crankLoop', 'ford', 1.247, 2.388, {'crankRpm': 170}),
            ('handCrank', 'crank', 31.95, 32.45),
            ('shutdown', 'jeep', 55.2, 57.0),
        ],
        'level': [('idle', 'idle', 'src')],
        'oneshotLevel': {'ford': (4.5, 9.0)},  # the starter as loud against the bank's idle as against the truck's own
        'idleCycles': True,
    },
    'engine-bank-utv': {
        # The UTV: a John Deere Gator idling, recorded on the vehicle (videog, Freesound 149193). A small three-cylinder
        # diesel at about 970 rpm with one sharp beat per cycle, so it's cut into whole cycles like the tractor. Revs from a
        # small Bobcat loader's diesel working (cognito perceptu, 174237). The shutdown borrows the tractor's. The starter is a
        # small tractor's quick diesel crank (radwoc, 256808), two compressions a loop at about 7 a second, a three-cylinder at
        # the UTV's 260 rpm, cut in the quiet between compressions.
        'segments': [
            ('idle', 'gat', 0.2, 14.2, (0.11, 0.14)),
            ('accel', 'bob', 168.0, 184.0, (0.04, 0.07)),
            ('decel', 'bob', 176.0, 184.0, (0.04, 0.07)),
        ],
        'oneshots': [
            ('starterEngage', 'rad', 0.14, 0.415),
            ('crankLoop', 'rad', 0.415, 0.614, {'crankRpm': 260}),
            ('shutdown', 't0', 61.4, 63.6),
        ],
        'level': [('idle', 'idle', 'gat'), ('idle', 'accel', 'bob')],
        'fixedGain': {'t0': 1.503},  # as in engine-bank-tractor, which the UTV used before
        # Each starter as loud, against the bank's idle, as it is against its own engine's idle in its recording.
        'oneshotLevel': {'rad': (2.0, 7.0)},
        'idleCycles': True,
        'revTail': 0.9,
        'revOdd': 0.3,
    },
    'engine-bank-tdi': {
        # The 200TDi. Its idle is a Ford Transit's 2.5 litre direct-injection diesel ticking over (Mullumbimby, 622829), the
        # same old clattery kind of four as a 200TDi, at about 960 rpm with its beats in groups of four: cut into whole cycles
        # and read in order, from 8 s, past a belt screech at 6 to 7.8 s. Its revs are a Land Rover Safari diesel's (D.jones,
        # 521892), rising from about 1,350 to 2,100 rpm at 10 to 14.5 s and falling back at 14.5 to 16.2 s. The starter and
        # the shutdown are a Citroen Jumpy van's diesel (chlund, 500193): three compressions a loop at about 7.5 a second, a
        # four at the 200TDi's 230 rpm, and the run-down at 16.2 to 17.4 s. The turbo is made in the worklet (turboSample).
        'segments': [
            ('idle', 'tra', 8.0, 26.0, (0.11, 0.145)),
            ('accel', 'saf', 10.0, 14.5, (0.05, 0.095)),
            ('decel', 'saf', 14.5, 16.2, (0.05, 0.095)),
        ],
        'oneshots': [
            ('starterEngage', 'jumpy', 1.0, 1.273),
            ('crankLoop', 'jumpy', 1.273, 1.716, {'crankRpm': 230}),
            ('shutdown', 'jumpy', 16.2, 17.4),
        ],
        'level': [('idle', 'idle', 'tra'), ('idle', 'accel', 'saf')],
        'oneshotLevel': {'jumpy': (3.0, 10.0)},  # the starter and run-down as loud against the bank's idle as against the van's own
        'idleCycles': True,
        'revTail': 0.9,
        'revOdd': 0.3,
    },
    'engine-bank-finch': {
        # Amy's Finch: TRP's small car idling in Blyth (Freesound 577503, CC0), picked by ear on the review page (#857). Its idle
        # from 1.5 to 23.25 s, measured at 652 rpm as a four (a whole cycle every 184 ms) and barely wandering, cut into whole
        # cycles. The starter is a car that won't start (jerry.berumen, Freesound 511685, CC0): seven seconds of even cranking,
        # a compression every 120 to 140 ms; the loop is its four steadiest (two turns at about 220 rpm), cut just ahead of a
        # compression so it goes round on the beat. The run-down is a 1970s MG switched off (jedg, Freesound 505816, CC0).
        'segments': [
            ('idle', 'src', 1.5, 23.25, (0.15644171779141103, 0.21165644171779138)),
        ],
        'oneshots': [
            ('starterEngage', 'st', 0.18, 0.42),
            ('crankLoop', 'st', 2.388, 2.933, {'crankRpm': 220}),
            ('shutdown', 'off', 13.95, 15.3),
        ],
        'level': [('idle', 'idle', 'src')],
        'oneshotGain': {'st': 6},  # the crank about 10 dB under the idle, as a starter heard from beside the car is
        'oneshotLevel': {'off': (8.0, 13.5)},  # the run-down as loud against the bank's idle as against the MG's own
        'idleCycles': True,
    },
    'engine-bank-vauclair': {
        # Your Vauclair: greatsoundstube's diesel car recorded under the bonnet (Freesound 628539, CC0), picked by ear on the
        # review page (#857). Its idle from 26.5 to 56.5 s, measured at 858 rpm as a four: it starts after a clonk at 25.85 s
        # (something metallic, a bonnet dropping), before which the recording is about 4 dB quieter, so a cut never spans it.
        # The starter is the Citroen Jumpy van's diesel crank (chlund, 500193, CC0) as the 200TDi's; the run-down is a diesel
        # car switched off (BeeProductive, Freesound 395586, CC0).
        'segments': [
            ('idle', 'src', 26.5, 56.5, (0.11888111888111888, 0.16083916083916083)),
        ],
        'oneshots': [
            ('starterEngage', 'jumpy', 1.0, 1.273),
            ('crankLoop', 'jumpy', 1.273, 1.716, {'crankRpm': 230}),
            ('shutdown', 'off', 39.7, 41.6),
        ],
        'level': [('idle', 'idle', 'src')],
        'oneshotLevel': {'jumpy': (3.0, 10.0), 'off': (10.0, 20.0)},  # each as loud against the bank's idle as against its own
        'idleCycles': True,
    },
    'engine-bank-griffin': {
        # Jess's Griffin: loganzsound's small saloon idling on a loud sports exhaust (Freesound 874840, CC0), picked by ear on the
        # review page (#857). Its first 30 s, measured at 886 rpm as a four, cut into whole cycles. The starter is the same
        # won't-start car as the Finch's (Freesound 511685), its second go: a little quicker, about 240 rpm. The run-down is the
        # Finch's, the 1970s MG switched off (505816); it has no stall of its own, so a stall runs down the same way.
        'segments': [
            ('idle', 'src', 0.0, 30.0, (0.11512415349887134, 0.15575620767494358)),
        ],
        'oneshots': [
            ('starterEngage', 'st', 12.85, 13.05),
            ('crankLoop', 'st', 14.373, 14.872, {'crankRpm': 240}),
            ('shutdown', 'off', 13.95, 15.3),
        ],
        'level': [('idle', 'idle', 'src')],
        'oneshotGain': {'st': 7},
        'oneshotLevel': {'off': (8.0, 13.5)},
        'idleCycles': True,
    },
}


def load(path):
    with wave.open(path) as w:
        assert w.getframerate() == SR and w.getnchannels() == 1 and w.getsampwidth() == 2, path
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def envelope(x, smooth):
    k = max(1, int(SR * smooth))
    e = np.convolve(np.abs(x), np.ones(k) / k, mode='same')
    return e[:: SR // ENV_RATE]


def local_period(env, t, lo, hi, win):
    """Autocorrelation estimate of the pulse period around env index t."""
    a = max(0, t - win // 2)
    seg = env[a : a + win] - env[a : a + win].mean()
    ac = np.correlate(seg, seg, 'full')[len(seg) - 1 :]
    lo_i, hi_i = int(lo * ENV_RATE), min(int(hi * ENV_RATE), len(ac) - 1)
    return (lo_i + int(np.argmax(ac[lo_i:hi_i]))) / ENV_RATE


def find_peaks(env, lo, hi):
    """Follows the pulse train: each peak is the loudest point about one period after the last."""
    win = int(max(0.3, hi * 4) * ENV_RATE)
    p = local_period(env, win // 2, lo, hi, win)
    first = int(np.argmax(env[: int(p * ENV_RATE) + 1]))
    peaks = [first]
    while True:
        p = local_period(env, peaks[-1], lo, hi, win)
        a = peaks[-1] + int(0.72 * p * ENV_RATE)
        b = peaks[-1] + int(1.28 * p * ENV_RATE)
        if b >= len(env):
            break
        peaks.append(a + int(np.argmax(env[a:b])))
    return np.array(peaks) / ENV_RATE


def follow_track(env, peaks, passes=2):
    """Re-places peaks along the smoothed period of the rev rise. find_peaks searches a wide window, so in a busy stretch it
    sometimes lands on an echo: one firing short and the next long by as much, which no engine does. Here each peak is the
    loudest point within 12% of the median of the nine periods around it."""
    for _ in range(passes):
        d = np.diff(peaks)
        track = np.array([np.median(d[max(0, i - 4) : i + 5]) for i in range(len(d))])
        placed = [peaks[0]]
        for i, p in enumerate(track):
            a = int((placed[-1] + 0.88 * p) * ENV_RATE)
            b = int((placed[-1] + 1.12 * p) * ENV_RATE) + 1
            if b >= len(env):
                break
            placed.append((a + int(np.argmax(env[a:b]))) / ENV_RATE)
        peaks = np.array(placed)
    return peaks


def steady_cuts(x, peaks, cuts):
    """Cuts at a steady distance before each followed peak: the median of how far cut_points put the nine cuts around it,
    snapped to the nearest rising zero crossing. In a busy rev stretch cut_points' quietest spot jumps about within the gap,
    which would give firings of uneven lengths from an even rhythm."""
    lead = np.array([int(p * SR) for p in peaks]) - np.array(cuts)
    out = []
    for i, p in enumerate(peaks):
        q = min(len(x) - 1, max(0, int(p * SR) - int(np.median(lead[max(0, i - 4) : i + 5]))))
        lo, hi = max(1, q - int(0.0008 * SR)), min(len(x) - 1, q + int(0.0008 * SR))
        zc = [k for k in range(lo, hi) if x[k - 1] <= 0 < x[k]]
        out.append(min(zc, key=lambda k: abs(k - q)) if zc else q)
    return out


def cut_points(x, peaks, smooth_env):
    """Where to cut before each thump: find where its attack starts, then take the
    quietest zero crossing just ahead of that, so a grain never carries the start
    of the next thump and never begins partway into its own."""
    cuts = []
    for i, p in enumerate(peaks):
        pi = min(int(p * SR), len(x) - 1)
        prev = int(peaks[i - 1] * SR) if i > 0 else max(0, pi - int(0.1 * SR))
        period = pi - prev
        # Attack start: walk back from the peak until the envelope drops near the local floor.
        floor_lo = prev + int(0.3 * period)
        floor = smooth_env[floor_lo:pi].min() if pi > floor_lo else 0
        level = floor + 0.2 * (smooth_env[pi] - floor)
        j = pi
        while j > floor_lo and smooth_env[j] > level:
            j -= 1
        # Quietest spot in the stretch just before the attack, snapped to a zero crossing.
        a = max(floor_lo, j - int(0.25 * period))
        q = a + int(np.argmin(smooth_env[a : j + 1])) if j > a else j
        lo, hi = max(1, q - int(0.0015 * SR)), min(len(x) - 1, q + int(0.0015 * SR))
        zc = [k for k in range(lo, hi) if x[k - 1] <= 0 < x[k]]
        cuts.append(min(zc, key=lambda k: abs(k - q)) if zc else q)
    return cuts


def whole_cycle_cuts(x, lo, hi):
    """Cuts a steady multi-cylinder engine into whole cycles that all start just before the same cylinder's beat. Following
    single beats (find_peaks) lands on whichever cylinder is loudest nearby, so cuts drift by a beat either way and grains come
    out three, four or five beats long. Here the cycle's average shape is the template, and each cut is placed where the next
    cycle best matches it, about one period on from the last."""
    step = SR // ENV_RATE
    rate = SR / step
    e = envelope(x, 0.004)
    e = e - e.mean()
    ac = np.correlate(e, e, 'full')[len(e) - 1 :]
    lo_i, hi_i = int(lo * rate), int(hi * rate)
    n = lo_i + int(np.argmax(ac[lo_i:hi_i]))  # the cycle, in envelope samples
    # Average cycle on a fixed grid, then shift the grid to cut 6 ms ahead of its strongest beat.
    template = np.mean([e[s : s + n] for s in range(0, len(e) - n, n)], axis=0)
    first = (int(np.argmax(template)) - int(0.006 * rate)) % n
    w = max(2, n // 16)  # how far each cut may move from one period on
    starts = list(range(first, len(e) - n, n))
    for _ in range(2):
        template = np.mean([e[s : s + n] for s in starts], axis=0)
        starts = [starts[0]]
        while starts[-1] + n + w + n < len(e):
            guess = starts[-1] + n
            starts.append(max(range(guess - w, guess + w + 1), key=lambda s: float(np.dot(e[s : s + n], template))))
    # The cuts now agree with each other; move them all so they sit just ahead of the aligned cycle's strongest beat.
    template = np.mean([e[s : s + n] for s in starts], axis=0)
    shift = int(np.argmax(template)) - int(0.006 * rate)
    starts = [s + shift for s in starts if s + shift >= 0 and s + shift + n < len(e)]
    # Back to audio samples, each snapped to the nearest rising zero crossing.
    cuts = []
    for s in starts:
        q = s * step
        zc = [k for k in range(max(1, q - int(0.0015 * SR)), min(len(x) - 1, q + int(0.0015 * SR))) if x[k - 1] <= 0 < x[k]]
        cuts.append(min(zc, key=lambda k: abs(k - q)) if zc else q)
    return cuts


def split_cycles(x, cuts, n):
    """Cuts each whole cycle into n equal grains, each start snapped to the nearest rising zero crossing. For a two-stroke whose
    idle lumps along with a strong beat every few firings (four-stroking): the lump is easy to find in a noisy recording where
    the single firings aren't, and read back in order (readThrough), its slices keep the lumpy pattern at the engine's own
    firing rate instead of each firing playing only the start of a lump."""
    out = []
    for a, b in zip(cuts[:-1], cuts[1:]):
        for k in range(n):
            q = a + round(k * (b - a) / n)
            zc = [j for j in range(max(1, q - int(0.0015 * SR)), min(len(x) - 1, q + int(0.0015 * SR))) if x[j - 1] <= 0 < x[j]]
            out.append(min(zc, key=lambda j: abs(j - q)) if zc and k else q)
    out.append(cuts[-1])
    return out


def flatten(x, cuts, rms3000, slope, headroom):
    """Takes distance out of a recording of a machine moving about: rescales it so each
    pulse's loudness follows its rpm, (rpm / 3000) ** slope times rms3000, instead of
    how near the microphone it was. The gain is smoothed over about 0.3 s, so the
    pulse-to-pulse variation stays. Written at 1 / headroom of the final level so the
    file doesn't clip; the source gain puts it back."""
    centres = np.array([(a + b) / 2 for a, b in zip(cuts[:-1], cuts[1:])])
    rpm = 120 / (np.diff(cuts) / SR)
    w = int(0.3 * SR)
    loudness = np.sqrt(np.convolve(x**2, np.ones(w) / w, mode='same')) + 1e-6
    gains = []
    for c in centres:
        near = np.abs(centres - c) <= 0.15 * SR
        target = rms3000 / headroom * (np.median(rpm[near]) / 3000) ** slope
        gains.append(target / loudness[int(c)])
    # Don't let a quiet stretch (the machine out of earshot) be boosted into a roar.
    gains = np.minimum(gains, 3 * np.median(gains))
    return x * np.interp(np.arange(len(x)), centres, gains).astype(np.float32)


def eq_match(x, span, ref, max_db=12):
    """EQs a whole recording so its stretch `span` has the long-term tonal balance of `ref` (another recording's stretch):
    third-octave smoothed spectra, their ratio as a fixed filter, within max_db either way, flat outside 30 Hz to 8 kHz and at
    the same overall level, with peaks kept below full scale."""
    n = 8192
    f = np.fft.rfftfreq(n, 1 / SR)

    def third_octave(y):
        p = np.mean([np.abs(np.fft.rfft(y[i : i + n] * np.hanning(n))) ** 2 for i in range(0, len(y) - n, n // 2)], 0)
        out = p.copy()
        for i, fi in enumerate(f[1:], 1):
            out[i] = p[(f >= fi / 2 ** (1 / 6)) & (f <= fi * 2 ** (1 / 6))].mean()
        return out

    pa = third_octave(x[int(span[0] * SR) : int(span[1] * SR)])
    pb = third_octave(ref)
    ratio = np.sqrt(pb / pa)
    ratio /= np.sqrt((ratio**2 * pa).sum() / pa.sum())
    db = np.clip(20 * np.log10(ratio), -max_db, max_db)
    db[f < 30] = db[np.searchsorted(f, 30)]
    db[f > 8000] = db[np.searchsorted(f, 8000)]
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    gain = 10 ** (np.interp(np.fft.rfftfreq(size, 1 / SR), f, db) / 20)
    y = np.fft.irfft(np.fft.rfft(x, size) * gain, size)[: len(x)]
    # A boosted band can push peaks over full scale; keep it below, and the source gain puts the level back.
    return (y * min(1, 0.95 / np.abs(y).max())).astype(np.float32)

def pulse_reasons(x, cuts, kind, lo, hi, config):
    """Why each pulse between cuts fails, or None where it passes, from the segment's audio as the bank keeps it (after any
    flattening). Slicing and --recheck both use it, so a re-check gives the flags a re-slice would."""
    k = int(SR * 0.0008)
    fine_env = np.convolve(np.abs(x), np.ones(k) / k, mode='same')
    whole = kind == 'idle' and config.get('idleCycles')
    rev = kind in ('accel', 'decel')
    odd_limit = config.get('revOdd', 0.2) if rev else config.get('idleOdd', 0.2)
    tail_limit = config.get('revTail', 0.5) if rev else config.get('idleTail', 0.5)
    durs = np.diff(cuts) / SR
    reasons = []
    for i in range(len(cuts) - 1):
        s, e = cuts[i], cuts[i + 1]
        reason = None
        if e > s:
            dur = (e - s) / SR
            seg_env = fine_env[s:e]
            n = len(seg_env)
            med = np.median(durs[max(0, i - 3) : i + 4])
            if config.get('periodCheck') and not 0.85 * lo <= dur <= 1.15 * hi:
                reason = 'out of range'  # the tracker slipped: no real pulse is this long or short here
            elif abs(dur - med) / med > odd_limit:
                reason = 'odd length'
            elif not whole and tail_limit and seg_env[int(n * 0.8) :].max() > tail_limit * seg_env[: int(n * 0.4)].max():
                # (A whole cycle has its other cylinders' beats in it, so this check doesn't apply. Nor does it where revTail is
                # None: a single at high revs never goes quiet before its next firing, and followed peaks can't carry it.)
                reason = 'next thump in tail'
        reasons.append(reason)
    return reasons


# A whine: an idle firing whose strongest narrow peak from 2 to 6 kHz stands this many dB further over the 50 bins round it than
# its recording's firings usually do. The Ape's idle (the T185's) has a 3.2 to 3.6 kHz whine in a few stretches that was heard
# whenever one of their firings was picked. Relative to each recording's median, so one that is tonal all through (the Plover's)
# loses nothing (#852).
WHINE_OVER = 5.5
# Measured as the worklet plays a bank in a 48 kHz audio context, read with linear interpolation: the engine review fitted the
# 5.5 dB there, and measured at the bank's own 44.1 kHz the Plover's 5.8 kHz whistle, there all through, tips a firing over it.
WHINE_RATE = 48000
WHINE_N = 2048  # 43 ms from the firing's start, about one Ape firing


def at_whine_rate(audio):
    return np.interp(np.arange(len(audio) * WHINE_RATE // SR) * SR / WHINE_RATE, np.arange(len(audio)), audio)


def tonal_peak(heard, start):
    """How far the strongest narrow peak from 2 to 6 kHz in the WHINE_N samples of `heard` (at WHINE_RATE) from `start` stands
    over the 50 bins round it (the 5 nearest left out), in dB. As tools/engine-review/srcscan.mjs measures it."""
    seg = np.zeros(WHINE_N)
    part = heard[start : start + WHINE_N]
    seg[: len(part)] = part
    seg *= 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(WHINE_N) / WHINE_N)
    db = 10 * np.log10(np.abs(np.fft.rfft(seg)[: WHINE_N // 2]) ** 2 + 1e-20)
    ks = np.arange(int(np.floor(2000 / WHINE_RATE * WHINE_N)), int(np.ceil(6000 / WHINE_RATE * WHINE_N)))
    offs = np.array([d for d in range(-25, 26) if abs(d) > 2])
    around = np.sort(db[ks[:, None] + offs[None, :]], axis=1)[:, len(offs) // 2]
    return float((db[ks] - around).max())


def whine_check(audio, grains):
    """Marks each idle firing with a whine not ok, against its own kind's median (each kind of idle is one recording). Returns the
    firings it found whining."""
    heard = at_whine_rate(audio)
    whining = []
    for kind in sorted({g['kind'] for g in grains if g['kind'].startswith('idle')}):
        group = [g for g in grains if g['kind'] == kind]
        peaks = [tonal_peak(heard, round(g['start'] * WHINE_RATE)) for g in group]
        median = sorted(peaks)[len(peaks) // 2]
        for g, p in zip(group, peaks):
            if p > median + WHINE_OVER:
                whining.append(g)
                set_ok(g, False)
    return whining


# A spike: an idle grain whose sharpest moment, its peak over its RMS, stands this many dB over its recording's usual. The Griffin's
# old Carlton idle (engine-bank-corsa) had one cycle 7.75 dB over, where no other was 1 dB over, and as its 65 cycles were read in
# order it came round as a bump every 9 s at idle and every couple of seconds higher up (#1275). Against each kind's median, so a
# sharp-firing recording loses nothing for being sharp; the worst grain any other bank kept was 4.8 dB over, the T185's one 5.8.
SPIKE_OVER = 5.0


def crest_db(audio, grain):
    """A grain's peak over its RMS, in dB, read from the bank's audio from its start for its length."""
    seg = audio[round(grain['start'] * SR) : round((grain['start'] + grain['dur']) * SR)]
    if not len(seg):
        return 0.0
    return float(20 * np.log10(np.abs(seg).max() / (np.sqrt(np.mean(seg**2)) + 1e-12) + 1e-12))


def spike_check(audio, grains):
    """Marks each idle grain with a spike not ok, against its own kind's median (each kind of idle is one recording). Returns the
    grains it found spiking."""
    spiking = []
    for kind in sorted({g['kind'] for g in grains if g['kind'].startswith('idle')}):
        group = [g for g in grains if g['kind'] == kind]
        crests = [crest_db(audio, g) for g in group]
        median = sorted(crests)[len(crests) // 2]
        for g, c in zip(group, crests):
            if c >= median + SPIKE_OVER:
                spiking.append(g)
                set_ok(g, False)
    return spiking


def set_ok(grain, ok):
    """'ok': False sits after 'rms', where slicing puts it, so a re-checked bank reads as a re-sliced one."""
    rest = {key: grain.pop(key) for key in list(grain) if key not in ('kind', 'start', 'dur', 'tail', 'rpm', 'src', 'rms')}
    rest.pop('ok', None)
    if not ok:
        grain['ok'] = False
    grain.update(rest)


def recheck(name):
    """Runs every check on a bank's kept WAV (source/audio/, or public/audio/ before wav_to_flac has moved it) and rewrites only
    the 'ok' flags in its JSON, for a new check on a bank whose source recordings aren't to hand. Each segment is found again from
    BANKS, which must still describe the bank as it was cut. It only takes grains out of use: one the bank has as not ok stays so
    even if the checks now pass it (the ATC's last Vespa firing does, as a zero-length pulse beside it isn't in the JSON)."""
    config = BANKS[name]
    places = [os.path.join(ROOT, d, 'audio', f'{name}.wav') for d in ('public', 'source')]
    wav = next((p for p in places if os.path.exists(p)), None)
    assert wav, f'{name}: no kept WAV in {places[0]} or {places[1]}'
    audio = load(wav)
    path = os.path.join(ROOT, 'public', 'audio', f'{name}.json')
    with open(path) as f:
        text = f.read()
    bank = json.loads(text)
    grains = bank['grains']
    was_ok = [g.get('ok', True) for g in grains]
    base = 0
    rejected = {}
    passed = []  # the grains every check but the whine and the spike passes
    for kind, src, t0, t1, (lo, hi) in config['segments']:
        end = base + int(t1 * SR) - int(t0 * SR)
        mine = [g for g in grains if base <= round(g['start'] * SR) < end]
        assert mine and all(g['kind'] == kind and g['src'] == src for g in mine), f'{name}: BANKS no longer matches the bank at {kind} {src} {t0}'
        cuts = [round(g['start'] * SR) - base for g in mine] + [round((mine[-1]['start'] + mine[-1]['dur']) * SR) - base]
        for g, reason in zip(mine, pulse_reasons(audio[base:end], cuts, kind, lo, hi, config)):
            if reason:
                rejected[reason] = rejected.get(reason, 0) + 1
            else:
                passed.append(g)
            set_ok(g, not reason and g.get('ok', True))
        base = end
    assert base + sum(int(t1 * SR) - int(t0 * SR) for _, _, t0, t1, *_ in config['oneshots']) == len(audio), f'{name}: BANKS no longer matches its length'
    whining = {id(g) for g in whine_check(audio, grains)}
    spiking = {id(g) for g in spike_check(audio, grains)}
    usable = {id(g) for g, ok in zip(grains, was_ok) if ok}
    rejected['tonal whine'] = len(whining & usable)  # newly; the print gives every whining firing too
    rejected['spike'] = len(spiking & usable - whining)
    whining |= spiking  # out of use for either, as far as the count of ones kept out goes
    # Two cuts at one point aren't in the JSON, so a neighbour's median can come out differently from the slicer's.
    kept = sum(id(g) not in usable and id(g) not in whining for g in passed)
    with open(path, 'w') as f:
        if text.startswith('{\n'):
            json.dump(bank, f, indent=1, allow_nan=False)
        else:
            json.dump(bank, f, separators=(',', ':'), allow_nan=False)  # as wav_to_flac.py writes it
    before, after = sum(was_ok), sum(g.get('ok', True) for g in grains)
    print(f'{name}: {before} usable grains before, {after} after, rejected {rejected} ({len(whining)} whining or spiking in all); {kept} kept out of use that the checks now pass')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('bank', nargs='?', help=f'one of {", ".join(sorted(BANKS))}')
    ap.add_argument('sources', nargs='*', help='name=path.wav for each source the bank uses')
    ap.add_argument('--plot')
    ap.add_argument('--recheck', choices=sorted(BANKS), help="run the checks on this bank's kept WAV and rewrite only its 'ok' flags")
    ap.add_argument('--trial', help="a trial bank: its BANKS entry as JSON, with 'name'; the first positional is then a source")
    ap.add_argument('--out', help='with --trial, the folder the trial bank is written to (it never goes in public/audio)')
    args = ap.parse_args()
    if args.recheck:
        return recheck(args.recheck)
    out_dir = os.path.join(ROOT, 'public', 'audio')
    if args.trial:
        if not args.out:
            ap.error('--trial needs --out')
        with open(args.trial) as f:
            config = json.load(f)
        # JSON has no tuples: the segments' period range is unpacked as one.
        config['segments'] = [(k, src, t0, t1, tuple(rng)) for k, src, t0, t1, rng in config['segments']]
        if args.bank:
            args.sources.insert(0, args.bank)
        args.bank = config['name']
        out_dir = args.out
    elif not args.bank or not args.sources:
        ap.error('a bank and its sources, or --recheck <bank>')
    elif args.bank not in BANKS:
        ap.error(f'no bank {args.bank}: one of {", ".join(sorted(BANKS))}')
    else:
        config = BANKS[args.bank]
    sources = {}
    for item in args.sources:
        name, path = item.split('=', 1)
        sources[name] = load(path)
    if 'eqMatch' in config:
        eq = config['eqMatch']
        ref_src, r0, r1 = eq['like']
        sources[eq['source']] = eq_match(sources[eq['source']], eq['span'], sources[ref_src][int(r0 * SR) : int(r1 * SR)])

    out = []  # concatenated audio
    cursor = 0
    grains = []
    oneshots = {}
    plot_data = []
    rejected = {}

    def append(x):
        nonlocal cursor
        start = cursor
        out.append(x)
        cursor += len(x)
        return start

    for kind, src, t0, t1, (lo, hi) in config['segments']:
        x = sources[src][int(t0 * SR) : int(t1 * SR)]
        k = int(SR * 0.0008)
        fine_env = np.convolve(np.abs(x), np.ones(k) / k, mode='same')
        whole = kind == 'idle' and config.get('idleCycles')
        if whole:
            cuts = whole_cycle_cuts(x, lo, hi)
            if config.get('cycleSplit', 1) > 1:
                cuts = split_cycles(x, cuts, config['cycleSplit'])
        else:
            env = envelope(x, 0.0012)
            peaks = find_peaks(env, lo, hi)
            tracked = config.get('revTrack') and kind in ('accel', 'decel')
            if tracked:
                peaks = follow_track(env, peaks)
            cuts = cut_points(x, peaks, fine_env)
            if tracked:
                cuts = steady_cuts(x, peaks, cuts)
        flat = config.get('flatten')
        if flat and src in flat['sources']:
            x = flatten(x, cuts, flat['rms3000'], flat['slope'], flat['headroom'])
        base = append(x)
        reasons = pulse_reasons(x, cuts, kind, lo, hi, config)
        for i in range(len(cuts) - 1):
            s, e = cuts[i], cuts[i + 1]
            if e <= s:
                continue  # a noisy stretch can give two cuts at one point: there's no pulse between them
            dur = (e - s) / SR
            # Overlap into the quiet stretch before the next thump, for crossfading at playback.
            tail = int(min(0.003, 0.12 * dur) * SR)
            reason = reasons[i]
            if reason:
                rejected[reason] = rejected.get(reason, 0) + 1
            seg = x[s:e]
            # Pulses that fail the checks stay in the chain, so playback can read
            # straight through them, but never start a grain ('ok': False).
            grain = {
                'kind': kind,
                'start': (base + s) / SR,
                'dur': round(dur, 5),
                'tail': round(min(tail, len(x) - e) / SR, 5),
                'rpm': round(120 / dur, 1),
                'src': src,
                'rms': round(float(np.sqrt(np.mean(seg**2))), 5),
            }
            if reason:
                grain['ok'] = False
            if whole and config.get('cycleSplit', 1) > 1:
                grain['slice'] = i % config['cycleSplit']  # 0 is the slice with the bang in it
            grains.append(grain)
        plot_data.append((kind, src, t0, x, np.array(cuts) / SR))

    for name, src, t0, t1, *extra in config['oneshots']:
        x = sources[src][int(t0 * SR) : int(t1 * SR)].copy()
        if name == 'shutdown':
            fade = int(0.05 * SR)
            x[-fade:] *= np.linspace(1, 0, fade)
        oneshots[name] = {'start': append(x) / SR, 'dur': round(len(x) / SR, 5), **(extra[0] if extra else {})}
        # crankRpm on a crank loop: the cranking speed it plays at its recorded pace (the vehicle's own, on a good battery).
        if src in config.get('oneshotGain', {}):
            oneshots[name]['gain'] = config['oneshotGain'][src]  # a borrowed recording with no idle of its own to match against: set by ear
        lvl = config.get('oneshotLevel', {}).get(src)
        if lvl:
            # Its own engine's idle, from the same recording, set to the bank's idle level: the starter keeps its loudness against it.
            own = sources[src][int(lvl[0] * SR) : int(lvl[1] * SR)]
            oneshots[name]['gain'] = round(TARGET_IDLE_RMS / float(np.sqrt(np.mean(own**2))), 3)

    audio = np.concatenate(out)
    # Level-match the two machines where they meet: the rev recording's idle against the quad's idle.
    def median_rms(k, src=None):
        return float(np.median([g['rms'] for g in grains if g['kind'] == k and g.get('ok', True) and (src is None or g['src'] == src)]))

    levels = config['level']
    norm = TARGET_IDLE_RMS / median_rms(levels[0][0])
    source_gain = {name: norm for name in sources}
    # (base kind, other kind, other source[, base source]): scale the other source so
    # its grains of that kind match the base's. Chained pairs build on earlier ones.
    for base_kind, other_kind, other_src, *base_src in levels:
        bs = base_src[0] if base_src else None
        base_gain = source_gain[bs] if bs else norm
        source_gain[other_src] = base_gain * median_rms(base_kind, bs) / median_rms(other_kind, other_src)
    if 'flatten' in config:
        for name in config['flatten']['sources']:
            source_gain[name] = config['flatten']['headroom']
    # Borrowed starter and shutdown recordings keep the gain they have in the bank the vehicle used before, so changing its
    # idle recording doesn't make its starter louder or quieter.
    source_gain.update(config.get('fixedGain', {}))
    # After the levels are set, so taking a whining stretch out of use doesn't move a bank's loudness (and --recheck, which keeps
    # the gains, gives the same bank).
    was_ok = {id(g) for g in grains if g.get('ok', True)}
    rejected['tonal whine'] = sum(id(g) in was_ok for g in whine_check(audio, grains))
    # The same for a spike (#1275), counting only grains the whine check left in use.
    still_ok = {id(g) for g in grains if g.get('ok', True)}
    rejected['spike'] = sum(id(g) in still_ok for g in spike_check(audio, grains))

    os.makedirs(out_dir, exist_ok=True)
    with wave.open(os.path.join(out_dir, f'{args.bank}.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())
    bank = {
        'file': f'audio/{args.bank}.wav',
        'sampleRate': SR,
        'strokes': 4,
        'crankRpm': 320,  # cranking speed the crank loop plays back at its natural rate
        'sourceGain': {name: round(g, 3) for name, g in source_gain.items()},
        'grains': grains,
        'oneshots': oneshots,
    }
    if config.get('idleCycles'):
        bank['readThrough'] = True  # idle grains are whole, matching cycles: play them in recording order (engineWorklet.js)
    with open(os.path.join(out_dir, f'{args.bank}.json'), 'w') as f:
        json.dump(bank, f, indent=1, allow_nan=False)  # NaN isn't JSON: the browser would refuse the whole bank

    for k in ('idle', 'idle2', 'idle3', 'accel', 'decel'):
        rpms = [g['rpm'] for g in grains if g['kind'] == k and g.get('ok', True)]
        if not rpms:
            continue
        print(f'{k:6s} {len(rpms):4d} grains, rpm {min(rpms):.0f} to {max(rpms):.0f}')
    print(f'source gains {source_gain}, {len(audio) / SR:.1f} s, peak {np.abs(audio).max():.2f}, rejected {rejected}')

    if args.plot:
        import matplotlib

        matplotlib.use('Agg')
        import matplotlib.pyplot as plt

        fig, axes = plt.subplots(len(plot_data), 1, figsize=(16, 2.2 * len(plot_data)))
        for ax, (kind, src, t0, x, peaks) in zip(axes, plot_data):
            t = np.arange(len(x)) / SR
            ax.plot(t, x, lw=0.3)
            for p in peaks:
                ax.axvline(p, color='r', lw=0.5)
            ax.set_title(f'{kind} ({src} from {t0}s): {len(peaks)} cuts', loc='left', fontsize=9)
            ax.set_xlim(0, min(t[-1], 1.2))
        plt.tight_layout()
        plt.savefig(args.plot, dpi=60)


if __name__ == '__main__':
    main()
