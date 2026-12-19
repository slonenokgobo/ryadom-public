"""Feature reading and the Whisper-to-GigaAM conversion. numpy only."""
import unittest
import numpy as np
import voice_features as v

class Filters(unittest.TestCase):
    def test_whisper_filters_match_whisper(self):
        # Values from Whisper Tiny's preprocessor_config.json (mel_filters[mel][bin]).
        w=v.whisper_filters()
        self.assertEqual(w.shape,(201,80))
        self.assertAlmostEqual(w[1,0],0.02486259490251541,places=7)
        self.assertAlmostEqual(w.max(),0.025880683213472366,places=7)

    def test_gigaam_filters(self):
        g=v.gigaam_filters()
        self.assertEqual(g.shape,(161,64))
        self.assertAlmostEqual(g.max(),1,places=2)
        self.assertTrue((g>=0).all())

class Read(unittest.TestCase):
    def test_gigaam_payload(self):
        x=np.random.default_rng(0).uniform(-20,10,(64,37)).astype('<f4')
        np.testing.assert_array_equal(v.read(v.MAGIC+x.tobytes()),x)

    def test_rejects_bad_payloads(self):
        for bad in [v.MAGIC,v.MAGIC+bytes(4*63),v.MAGIC+np.full((64,2),np.nan,'<f4').tobytes(),
                    v.MAGIC+np.full((64,2),99,'<f4').tobytes(),v.MAGIC+bytes(4*64*3001),bytes(4*1000)]:
            with self.assertRaises(ValueError):
                v.read(bad)

    def test_whisper_payload_is_converted(self):
        # A Whisper clip: one second of signal, then the zero padding Whisper adds up to 30 seconds.
        x=np.full((80,3000),-0.5,'<f4')
        x[:,:100]=np.random.default_rng(1).uniform(0,1,(80,100))
        g=v.read(x.tobytes())
        self.assertEqual(g.shape,(64,99))
        self.assertTrue(np.isfinite(g).all())
        self.assertTrue((g>=v.FLOOR).all() and (g<=v.CEIL).all())

    def test_conversion_keeps_levels(self):
        # Flat power in every Whisper band should give flat power density in GigaAM's bands.
        level=-2.0
        x=np.full((80,3000),-0.5,'<f4'); x[:,:50]=(level+4)/4
        g=v.from_whisper(x)
        density=g-np.log(v.gigaam_filters().sum(0))[:,None]
        self.assertLess(np.ptp(density[5:60,0]),1.0)

if __name__=='__main__': unittest.main()
