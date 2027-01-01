import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('TorchVision and TorchAudio', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('torch.nn.Module.eval');
  entry('torch.Tensor.mean');
  entry('torchvision.models.resnet18', 'torchvision.models.ResNet');
  entry('torchvision.models.ResNet', 'torchvision.models.ResNet', ['torch.nn.Module']);
  entry('torchaudio.transforms.Resample', 'torchaudio.transforms.Resample', ['torch.nn.Module']);
  entry('torchaudio.transforms.Resample.forward', 'torch.Tensor');
  entry('torchvision.models.ResNet18_Weights.DEFAULT', 'torchvision.models.ResNet18_Weights');
  index.get('torchvision.models.ResNet18_Weights.DEFAULT')!.attribute = true;
  entry('torchvision.models.ResNet18_Weights', 'torchvision.models.ResNet18_Weights', ['torchvision.models.WeightsEnum']);
  entry('torchvision.models.WeightsEnum.transforms');

  test('tracks inherited PyTorch methods from a model builder', () => {
    const code = 'from torchvision import models\nmodel = models.resnet18(weights=None)\nmodel.eval()';
    assert.ok(hits(code).includes('torch.nn.Module.eval'));
  });

  test('tracks the tensor returned by an audio transform', () => {
    const code = 'from torchaudio.transforms import Resample\nresample = Resample(8000, 4000)\ny = resample(x)\ny.mean()';
    assert.ok(hits(code).includes('torch.Tensor.mean'));
    assert.equal(hits(code + '\ny = other\ny.mean()').filter(k => k === 'torch.Tensor.mean').length, 1);
  });

  test('resolves preprocessing on the default weights', () => {
    const code = 'from torchvision.models import ResNet18_Weights as W\nweights = W.DEFAULT\nweights.transforms()';
    assert.ok(hits(code).includes('torchvision.models.WeightsEnum.transforms'));
  });
});
