"""Construct a synthetic NIfTI with reflected X and permuted Y/Z."""
import gzip
import struct
from prepare import convert
import numpy as np
import base64

header = bytearray(352)
struct.pack_into('<i',header,0,348)
struct.pack_into('<8h',header,40,3,96,96,96,1,1,1,1)
struct.pack_into('<hh',header,70,4,16)
struct.pack_into('<3f',header,108,352,2,1)
header[123] = 2
struct.pack_into('<h',header,254,1)
struct.pack_into('<12f',header,280,-2,0,0,80,0,0,2,10,0,2,0,-7)
header[344:348] = b'n+1\0'
source = np.zeros((96,)*3,dtype='<i2')
source[8:28,40:67,5:34] = 100
asset = convert(gzip.compress(header+source.tobytes(order='F')),'Case0-T1')
actual = np.frombuffer(base64.b64decode(asset['bytes']),dtype='u1').reshape(source.shape,order='F')
assert asset['spacing']==2 and asset['window']==[0,201]
np.testing.assert_array_equal(actual,np.where(source[::-1].transpose(0,2,1),255,1))
for index in (123,254,344):
    invalid = header.copy()
    invalid[index] = 0
    try:
        convert(invalid,'Case0-T1')
    except ValueError:
        continue
    raise AssertionError(index)
print('PASS: synthetic NIfTI reflection, permutation, scaling and 3 invalid headers')
