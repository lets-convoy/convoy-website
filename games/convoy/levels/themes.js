// Looks shared by the levels. A level names one as its `theme` and can override any value.
// far, mid and near are the skyline layers; edge, road and low are the bands of the ground.
window.CONVOY_LEVELS = [];
window.CONVOY_THEMES = {
  highway: { surface: 'road', ridge: 'peak', rise: 0.7, scenery: 'pole', paved: true, grip: 14,
    sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', edge: '#D9C79A', road: '#66737C', low: '#C9A85A', rut: '#F3E6CB', gap: '#22333F', dust: '#B9C3C8' },
  alpine: { ridge: 'peak', scenery: 'tree',
    sky: '#F3E6CB', far: '#8FA3AB', mid: '#3C5361', near: '#22333F', edge: '#A9672F', road: '#E0A23A', low: '#C98529', rut: '#EDBE68', gap: '#6B3F23', dust: '#F3E6CB' },
  redrock: { surface: 'rock', ridge: 'mesa', scenery: 'bush', sun: '#FBF6EA', rock: ['#7E3B27', '#C9774B'], slab: ['#C9774B', '#8F452C'],
    sky: '#F4D29C', far: '#DC9C6B', mid: '#B8623A', near: '#7E3B27', edge: '#7E3B27', road: '#E8B874', low: '#C4803F', rut: '#F4D29C', gap: '#5A2A1D', dust: '#F4D29C' },
  granite: { ridge: 'peak', scenery: 'tree', leaf: '#2F5446', rock: ['#6F7B80', '#E4E0D4'], slab: ['#E4E0D4', '#8B9296'],
    sky: '#DCE6EA', far: '#B7C3C8', mid: '#8FA3AB', near: '#4F6672', edge: '#7F8781', road: '#CFC8B6', low: '#A9A595', rut: '#E4DECF', gap: '#4F5B60', dust: '#EFEADD' },
  desert: { surface: 'sand', ridge: 'peak', rise: 0.75, scenery: 'cactus', sun: '#FBF6EA', rock: ['#6B4632', '#B98A62'], slab: ['#B98A62', '#6B4632'],
    sky: '#F6DDB5', far: '#CDA680', mid: '#A06F4D', near: '#5F4130', edge: '#8A5C3C', road: '#DDB27C', low: '#BE8C58', rut: '#EBCB9C', gap: '#4A2F22', dust: '#EFD7AE' },
  forest: { ridge: 'hill', scenery: 'oak', leaf: '#5F7A3C', rock: ['#5B5F55', '#A9AD9B'], slab: ['#A9AD9B', '#5B5F55'],
    sky: '#ECE8CF', far: '#B9BE90', mid: '#7F9058', near: '#46583A', edge: '#5A4630', road: '#B98A5A', low: '#7C6040', rut: '#CDA377', gap: '#3F2E20', dust: '#D9BD93' },
  prairie: { ridge: 'hill', rise: 0.4, scenery: 'grass', rock: ['#8A7A5C', '#DCCDA4'], slab: ['#DCCDA4', '#8A7A5C'],
    sky: '#F7E7BF', far: '#D9C57F', mid: '#BC9F4E', near: '#857238', edge: '#8D7A3C', road: '#D6BA8A', low: '#B8963F', rut: '#E8D3AA', gap: '#5C4A2A', dust: '#EFE0BC' },
  dunes: { surface: 'sand', ridge: 'hill', rise: 0.8, scenery: 'grass', grip: 6, slab: ['#F1DDAE', '#C99C52'],
    sky: '#CFE0E2', far: '#7FA9B8', mid: '#E3C585', near: '#CFA45C', edge: '#CFA45C', road: '#EBD09A', low: '#D9B877', rut: '#F6E5BD', gap: '#A87C3C', dust: '#F6E5BD' },
  snow: { surface: 'snow', ridge: 'peak', scenery: 'tree', snow: true, grip: 2.6, rock: ['#3C5361', '#FBF6EA'],
    sky: '#CFDDE3', far: '#B3C5CE', mid: '#7390A0', near: '#3C5361', edge: '#A9BFCA', road: '#F4F1E8', low: '#D5E0E4', rut: '#C6D5DC', gap: '#5F8FA6', dust: '#B3C5CE' },
  night: { ridge: 'peak', scenery: 'tree', night: true, sun: '#F3E6CB', grip: 10,
    sky: '#16232D', far: '#34495A', mid: '#22333F', near: '#111B22', edge: '#5E3D24', road: '#9A6E38', low: '#6B4A25', rut: '#B38548', gap: '#0B1217', dust: '#C9A26B' }
};
