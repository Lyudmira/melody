import { isBlockedPreviewUrl } from './rewriteExternalResources';

const dangerousUrl = /^\s*javascript:/i;

export const sanitizeStreamingDocument = (root: ParentNode) => {
  root.querySelectorAll('script,object,embed,iframe,meta[http-equiv="refresh"]').forEach((node) => node.remove());
  root.querySelectorAll('*').forEach((node) => {
    for (const attribute of Array.from(node.attributes)) {
      const name = attribute.name.toLowerCase();
      if (/^on/i.test(attribute.name) || name === 'srcdoc') node.removeAttribute(attribute.name);
      if (['href', 'src', 'action', 'formaction', 'xlink:href'].includes(name) && (dangerousUrl.test(attribute.value) || isBlockedPreviewUrl(attribute.value))) node.removeAttribute(attribute.name);
    }
  });
};
