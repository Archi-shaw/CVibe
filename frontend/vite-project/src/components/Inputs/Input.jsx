import React, { useId, useState } from 'react';
import { LuEye, LuEyeOff } from 'react-icons/lu';

const Input = ({ value, onChange, label, placeholder, type = 'text', hint, error, autoComplete, required, name, ...rest }) => {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <div>
      {label && <label htmlFor={id} className="label">{label}{required && <span className="text-red-500"> *</span>}</label>}
      <div className="relative">
        <input id={id} name={name} type={type === 'password' ? (show ? 'text' : 'password') : type} placeholder={placeholder} value={value ?? ''} onChange={onChange}
          autoComplete={autoComplete} required={required} aria-invalid={Boolean(error)} className={`input ${type === 'password' ? 'pr-10' : ''} ${error ? 'border-red-400' : ''}`} {...rest} />
        {type === 'password' && (
          <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-subtle hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <LuEyeOff /> : <LuEye />}
          </button>
        )}
      </div>
      {error ? <p className="text-xs text-red-500 mt-1">{error}</p> : hint && <p className="text-xs text-subtle mt-1">{hint}</p>}
    </div>
  );
};

export default Input;
